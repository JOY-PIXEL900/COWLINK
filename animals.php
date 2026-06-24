<?php
/**
 * CowLink - animals.php
 * Herd management CRUD.
 *
 * GET    /animals.php            -> list all animals for the logged-in farmer
 * GET    /animals.php?id=xxx     -> get a single animal with related records
 * POST   /animals.php            -> create a new animal
 * PUT    /animals.php?id=xxx     -> update an animal
 * DELETE /animals.php?id=xxx     -> delete an animal
 */

require_once __DIR__ . '/../config/helpers.php';

$userId = requireAuth();
$pdo = getDbConnection();
$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {
    case 'GET':
        handleGet($pdo, $userId);
        break;
    case 'POST':
        handleCreate($pdo, $userId);
        break;
    case 'PUT':
        handleUpdate($pdo, $userId);
        break;
    case 'DELETE':
        handleDelete($pdo, $userId);
        break;
    default:
        sendError('Method not allowed.', 405);
}

function rowToAnimal($row) {
    $row['statuses'] = $row['statuses'] ? json_decode($row['statuses'], true) : [];
    $row['lactation'] = (int) $row['lactation'];
    return $row;
}

function handleGet($pdo, $userId) {
    $id = $_GET['id'] ?? null;

    if ($id) {
        $stmt = $pdo->prepare('SELECT * FROM animals WHERE id = ? AND user_id = ?');
        $stmt->execute([$id, $userId]);
        $animal = $stmt->fetch();

        if (!$animal) {
            sendError('Animal not found.', 404);
        }
        $animal = rowToAnimal($animal);

        // Recent milk yield - last 7 days
        $stmt = $pdo->prepare(
            'SELECT record_date, session_4am, session_10am, session_4pm, session_9pm,
                    (session_4am + session_10am + session_4pm + session_9pm) AS total
             FROM milk_records
             WHERE animal_id = ? AND user_id = ?
             ORDER BY record_date DESC
             LIMIT 7'
        );
        $stmt->execute([$id, $userId]);
        $animal['recent_milk'] = $stmt->fetchAll();

        // Breeding history
        $stmt = $pdo->prepare(
            'SELECT * FROM breeding_records WHERE animal_id = ? AND user_id = ? ORDER BY event_date DESC'
        );
        $stmt->execute([$id, $userId]);
        $animal['breeding_history'] = $stmt->fetchAll();

        // Health events
        $stmt = $pdo->prepare(
            'SELECT * FROM health_records WHERE animal_id = ? AND user_id = ? ORDER BY record_date DESC'
        );
        $stmt->execute([$id, $userId]);
        $animal['health_history'] = $stmt->fetchAll();

        sendResponse(true, $animal);
    } else {
        $stmt = $pdo->prepare('SELECT * FROM animals WHERE user_id = ? ORDER BY created_at DESC');
        $stmt->execute([$userId]);
        $animals = array_map('rowToAnimal', $stmt->fetchAll());
        sendResponse(true, $animals);
    }
}

function validateAnimalInput($input) {
    $name = cleanStr($input['name'] ?? '');
    $tag  = cleanStr($input['tag'] ?? '');
    $type = cleanStr($input['type'] ?? 'cow');
    $gender = cleanStr($input['gender'] ?? 'female');

    if ($name === '') {
        sendError('Animal name is required.');
    }
    if ($tag === '') {
        sendError('Ear tag number is required.');
    }
    if (!in_array($type, ['cow', 'calf'], true)) {
        sendError('Type must be either "cow" or "calf".');
    }
    if (!in_array($gender, ['male', 'female'], true)) {
        sendError('Gender must be either "male" or "female".');
    }

    return [$name, $tag, $type, $gender];
}

function handleCreate($pdo, $userId) {
    $input = getJsonInput();
    list($name, $tag, $type, $gender) = validateAnimalInput($input);

    // Check tag uniqueness per farm
    $stmt = $pdo->prepare('SELECT id FROM animals WHERE user_id = ? AND tag = ?');
    $stmt->execute([$userId, $tag]);
    if ($stmt->fetch()) {
        sendError('An animal with this ear tag already exists on your farm.');
    }

    $statuses = $input['statuses'] ?? [];
    if (!is_array($statuses)) {
        $statuses = [];
    }
    $primaryStatus = $statuses[0] ?? ($type === 'calf' ? 'Calf' : 'Lactating');

    $id = generateId('ani');

    $stmt = $pdo->prepare(
        'INSERT INTO animals
            (id, user_id, name, tag, type, gender, breed, dob, pen, lactation, rfid, dam_tag, sire_name, status, statuses)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        $id,
        $userId,
        $name,
        $tag,
        $type,
        $gender,
        cleanStr($input['breed'] ?? '') ?: null,
        cleanStr($input['dob'] ?? '') ?: null,
        cleanStr($input['pen'] ?? '') ?: null,
        (int) ($input['lactation'] ?? 0),
        cleanStr($input['rfid'] ?? '') ?: null,
        cleanStr($input['dam_tag'] ?? '') ?: null,
        cleanStr($input['sire_name'] ?? '') ?: null,
        $primaryStatus,
        json_encode($statuses),
    ]);

    $stmt = $pdo->prepare('SELECT * FROM animals WHERE id = ?');
    $stmt->execute([$id]);
    $animal = rowToAnimal($stmt->fetch());

    sendResponse(true, $animal, 'Animal registered successfully.', 201);
}

function handleUpdate($pdo, $userId) {
    $id = $_GET['id'] ?? null;
    if (!$id) {
        sendError('Animal id is required.');
    }

    $stmt = $pdo->prepare('SELECT * FROM animals WHERE id = ? AND user_id = ?');
    $stmt->execute([$id, $userId]);
    if (!$stmt->fetch()) {
        sendError('Animal not found.', 404);
    }

    $input = getJsonInput();
    list($name, $tag, $type, $gender) = validateAnimalInput($input);

    // Check tag uniqueness per farm (excluding this animal)
    $stmt = $pdo->prepare('SELECT id FROM animals WHERE user_id = ? AND tag = ? AND id != ?');
    $stmt->execute([$userId, $tag, $id]);
    if ($stmt->fetch()) {
        sendError('Another animal with this ear tag already exists on your farm.');
    }

    $statuses = $input['statuses'] ?? [];
    if (!is_array($statuses)) {
        $statuses = [];
    }
    $primaryStatus = $statuses[0] ?? ($type === 'calf' ? 'Calf' : 'Lactating');

    $stmt = $pdo->prepare(
        'UPDATE animals SET
            name = ?, tag = ?, type = ?, gender = ?, breed = ?, dob = ?, pen = ?,
            lactation = ?, rfid = ?, dam_tag = ?, sire_name = ?, status = ?, statuses = ?
         WHERE id = ? AND user_id = ?'
    );
    $stmt->execute([
        $name,
        $tag,
        $type,
        $gender,
        cleanStr($input['breed'] ?? '') ?: null,
        cleanStr($input['dob'] ?? '') ?: null,
        cleanStr($input['pen'] ?? '') ?: null,
        (int) ($input['lactation'] ?? 0),
        cleanStr($input['rfid'] ?? '') ?: null,
        cleanStr($input['dam_tag'] ?? '') ?: null,
        cleanStr($input['sire_name'] ?? '') ?: null,
        $primaryStatus,
        json_encode($statuses),
        $id,
        $userId,
    ]);

    $stmt = $pdo->prepare('SELECT * FROM animals WHERE id = ?');
    $stmt->execute([$id]);
    $animal = rowToAnimal($stmt->fetch());

    sendResponse(true, $animal, 'Animal updated successfully.');
}

function handleDelete($pdo, $userId) {
    $id = $_GET['id'] ?? null;
    if (!$id) {
        sendError('Animal id is required.');
    }

    $stmt = $pdo->prepare('DELETE FROM animals WHERE id = ? AND user_id = ?');
    $stmt->execute([$id, $userId]);

    if ($stmt->rowCount() === 0) {
        sendError('Animal not found.', 404);
    }

    sendResponse(true, null, 'Animal deleted successfully.');
}
