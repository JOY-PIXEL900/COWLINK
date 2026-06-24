<?php
/**
 * CowLink - breeding.php
 * Breeding & reproduction records.
 *
 * GET  /breeding.php             -> all breeding records (joined with animal info)
 * GET  /breeding.php?animal_id=  -> breeding records for one animal
 * POST /breeding.php             -> create a new breeding event
 */

require_once __DIR__ . '/../config/helpers.php';

$userId = requireAuth();
$pdo = getDbConnection();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    handleGet($pdo, $userId);
} elseif ($method === 'POST') {
    handleCreate($pdo, $userId);
} else {
    sendError('Method not allowed.', 405);
}

function handleGet($pdo, $userId) {
    $animalId = $_GET['animal_id'] ?? null;

    if ($animalId) {
        $stmt = $pdo->prepare(
            'SELECT b.*, a.name AS animal_name, a.tag AS animal_tag
             FROM breeding_records b
             JOIN animals a ON a.id = b.animal_id
             WHERE b.animal_id = ? AND b.user_id = ?
             ORDER BY b.event_date DESC'
        );
        $stmt->execute([$animalId, $userId]);
    } else {
        $stmt = $pdo->prepare(
            'SELECT b.*, a.name AS animal_name, a.tag AS animal_tag
             FROM breeding_records b
             JOIN animals a ON a.id = b.animal_id
             WHERE b.user_id = ?
             ORDER BY b.event_date DESC'
        );
        $stmt->execute([$userId]);
    }

    $records = $stmt->fetchAll();

    // Add gestation progress (% of 283 days) for records with a due date and no calving yet
    $today = new DateTime(date('Y-m-d'));
    foreach ($records as &$r) {
        if (!empty($r['due_date']) && $r['result'] === 'Positive') {
            $start = (new DateTime($r['event_date']))->getTimestamp();
            $due   = (new DateTime($r['due_date']))->getTimestamp();
            $now   = $today->getTimestamp();
            $totalSpan = max(1, $due - $start);
            $elapsed = min(max(0, $now - $start), $totalSpan);
            $r['gestation_progress_pct'] = round(($elapsed / $totalSpan) * 100, 1);
            $r['days_to_due'] = (int) ceil(($due - $now) / 86400);
        } else {
            $r['gestation_progress_pct'] = null;
            $r['days_to_due'] = null;
        }
    }

    sendResponse(true, $records);
}

function handleCreate($pdo, $userId) {
    $input = getJsonInput();

    $animalId = cleanStr($input['animal_id'] ?? '');
    $event     = cleanStr($input['event'] ?? '');
    $sire      = cleanStr($input['sire'] ?? '');
    $eventDate = cleanStr($input['event_date'] ?? date('Y-m-d'));
    $result    = cleanStr($input['result'] ?? 'Pending');
    $technician = cleanStr($input['technician'] ?? '');
    $signs     = cleanStr($input['signs'] ?? '');

    if ($animalId === '') {
        sendError('Please select an animal.');
    }
    if ($event === '') {
        sendError('Event type is required.');
    }

    $stmt = $pdo->prepare('SELECT id, statuses FROM animals WHERE id = ? AND user_id = ?');
    $stmt->execute([$animalId, $userId]);
    $animal = $stmt->fetch();
    if (!$animal) {
        sendError('Animal not found.', 404);
    }

    // Auto-calculate due date: 283 days from event date when result is Positive
    $dueDate = null;
    if ($result === 'Positive') {
        $dt = new DateTime($eventDate);
        $dt->modify('+283 days');
        $dueDate = $dt->format('Y-m-d');
    }

    $id = generateId('brd');
    $stmt = $pdo->prepare(
        'INSERT INTO breeding_records
            (id, animal_id, user_id, event, sire, event_date, result, due_date, technician, signs)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        $id, $animalId, $userId, $event,
        $sire ?: null, $eventDate, $result ?: null, $dueDate,
        $technician ?: null, $signs ?: null,
    ]);

    // Update animal status based on event/result
    $statuses = $animal['statuses'] ? json_decode($animal['statuses'], true) : [];
    if ($result === 'Positive' && !in_array('Pregnant', $statuses, true)) {
        $statuses[] = 'Pregnant';
        $upd = $pdo->prepare('UPDATE animals SET statuses = ?, status = ? WHERE id = ?');
        $upd->execute([json_encode($statuses), 'Pregnant', $animalId]);
    } elseif ($event === 'Calving') {
        $statuses = array_values(array_diff($statuses, ['Pregnant']));
        if (!in_array('Lactating', $statuses, true)) {
            $statuses[] = 'Lactating';
        }
        $upd = $pdo->prepare('UPDATE animals SET statuses = ?, status = ?, lactation = lactation + 1 WHERE id = ?');
        $upd->execute([json_encode($statuses), 'Lactating', $animalId]);
    }

    $stmt = $pdo->prepare('SELECT * FROM breeding_records WHERE id = ?');
    $stmt->execute([$id]);

    sendResponse(true, $stmt->fetch(), 'Breeding record saved.', 201);
}
