<?php
/**
 * CowLink - health.php
 * Health & veterinary records.
 *
 * GET  /health.php             -> all health records (grouped-friendly: animal info joined)
 * GET  /health.php?animal_id=  -> health records for one animal
 * POST /health.php             -> create a new health record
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
            'SELECT h.*, a.name AS animal_name, a.tag AS animal_tag
             FROM health_records h
             JOIN animals a ON a.id = h.animal_id
             WHERE h.animal_id = ? AND h.user_id = ?
             ORDER BY h.record_date DESC'
        );
        $stmt->execute([$animalId, $userId]);
    } else {
        $stmt = $pdo->prepare(
            'SELECT h.*, a.name AS animal_name, a.tag AS animal_tag
             FROM health_records h
             JOIN animals a ON a.id = h.animal_id
             WHERE h.user_id = ?
             ORDER BY h.record_date DESC'
        );
        $stmt->execute([$userId]);
    }

    sendResponse(true, $stmt->fetchAll());
}

function handleCreate($pdo, $userId) {
    $input = getJsonInput();

    $animalId  = cleanStr($input['animal_id'] ?? '');
    $type      = cleanStr($input['type'] ?? '');
    $diagnosis = cleanStr($input['diagnosis'] ?? '');
    $drug      = cleanStr($input['drug'] ?? '');
    $dosage    = cleanStr($input['dosage'] ?? '');
    $route     = cleanStr($input['route'] ?? '');
    $recordDate = cleanStr($input['record_date'] ?? date('Y-m-d'));
    $vet       = cleanStr($input['vet'] ?? '');
    $withdrawalDays = (int) ($input['withdrawal_days'] ?? 0);
    $notes     = cleanStr($input['notes'] ?? '');

    if ($animalId === '') {
        sendError('Please select an animal.');
    }
    if ($type === '') {
        sendError('Event type is required.');
    }

    $stmt = $pdo->prepare('SELECT id FROM animals WHERE id = ? AND user_id = ?');
    $stmt->execute([$animalId, $userId]);
    if (!$stmt->fetch()) {
        sendError('Animal not found.', 404);
    }

    $id = generateId('hlt');
    $stmt = $pdo->prepare(
        'INSERT INTO health_records
            (id, animal_id, user_id, type, diagnosis, drug, dosage, route, record_date, vet, withdrawal_days, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        $id, $animalId, $userId, $type,
        $diagnosis ?: null, $drug ?: null, $dosage ?: null, $route ?: null,
        $recordDate, $vet ?: null, $withdrawalDays, $notes ?: null,
    ]);

    // If event suggests illness, reflect on animal's status list
    if (in_array($type, ['Illness', 'Injury'], true)) {
        $stmt = $pdo->prepare('SELECT statuses FROM animals WHERE id = ?');
        $stmt->execute([$animalId]);
        $row = $stmt->fetch();
        $statuses = $row && $row['statuses'] ? json_decode($row['statuses'], true) : [];
        if (!in_array('Sick', $statuses, true)) {
            $statuses[] = 'Sick';
            $upd = $pdo->prepare('UPDATE animals SET statuses = ?, status = ? WHERE id = ?');
            $upd->execute([json_encode($statuses), 'Sick', $animalId]);
        }
    }

    $stmt = $pdo->prepare('SELECT * FROM health_records WHERE id = ?');
    $stmt->execute([$id]);

    sendResponse(true, $stmt->fetch(), 'Health record saved.', 201);
}
