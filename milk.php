<?php
// =====================================================
// CowLink — Milk Records Endpoint
// GET  /api/endpoints/milk.php?date=YYYY-MM-DD  → animals + session totals
// POST /api/endpoints/milk.php                  → upsert one row
// =====================================================

require_once __DIR__ . '/../config/helpers.php';

$userId = requireAuth();
$pdo    = getDbConnection();
$method = $_SERVER['REQUEST_METHOD'];

// ------------------------------------------------------------------
// GET  — fetch all animals for the given date + their session totals
// ------------------------------------------------------------------
if ($method === 'GET') {
    $date = isset($_GET['date']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $_GET['date'])
        ? $_GET['date']
        : date('Y-m-d');

    $stmt = $pdo->prepare("
        SELECT
            a.id          AS animal_id,
            a.name,
            a.tag,
            a.type,
            a.status,
            a.statuses,
            COALESCE(m.session_4am,  0) AS session_4am,
            COALESCE(m.session_10am, 0) AS session_10am,
            COALESCE(m.session_4pm,  0) AS session_4pm,
            COALESCE(m.session_9pm,  0) AS session_9pm,
            m.recorded_by
        FROM animals a
        LEFT JOIN milk_records m
               ON m.animal_id  = a.id
              AND m.record_date = ?
              AND m.user_id    = ?
        WHERE a.user_id = ?
        ORDER BY a.name ASC
    ");
    $stmt->execute([$date, $userId, $userId]);
    $animals = $stmt->fetchAll();

    foreach ($animals as &$row) {
        $row['statuses']     = $row['statuses'] ? json_decode($row['statuses'], true) : [];
        $row['session_4am']  = (float) $row['session_4am'];
        $row['session_10am'] = (float) $row['session_10am'];
        $row['session_4pm']  = (float) $row['session_4pm'];
        $row['session_9pm']  = (float) $row['session_9pm'];
    }
    unset($row);

    // Session totals
    $ts = $pdo->prepare("
        SELECT
            COALESCE(SUM(session_4am),  0) AS session_4am,
            COALESCE(SUM(session_10am), 0) AS session_10am,
            COALESCE(SUM(session_4pm),  0) AS session_4pm,
            COALESCE(SUM(session_9pm),  0) AS session_9pm
        FROM milk_records
        WHERE user_id = ? AND record_date = ?
    ");
    $ts->execute([$userId, $date]);
    $totals = $ts->fetch();

    $daily_total = round(
        (float)$totals['session_4am']  +
        (float)$totals['session_10am'] +
        (float)$totals['session_4pm']  +
        (float)$totals['session_9pm'],
        2
    );

    sendResponse(true, [
        'date'           => $date,
        'animals'        => $animals,
        'session_totals' => $totals,
        'daily_total'    => $daily_total,
    ]);

// ------------------------------------------------------------------
// POST — upsert milk record for one animal on one date
// ------------------------------------------------------------------
} elseif ($method === 'POST') {
    $body = getJsonInput();

    $animal_id    = cleanStr($body['animal_id']   ?? '');
    $record_date  = cleanStr($body['record_date']  ?? date('Y-m-d'));
    $session_4am  = (float) ($body['session_4am']  ?? 0);
    $session_10am = (float) ($body['session_10am'] ?? 0);
    $session_4pm  = (float) ($body['session_4pm']  ?? 0);
    $session_9pm  = (float) ($body['session_9pm']  ?? 0);
    $recorded_by  = cleanStr($body['recorded_by']  ?? '');

    if ($animal_id === '' || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $record_date)) {
        sendError('animal_id and a valid record_date are required.');
    }

    // Verify animal belongs to this user
    $chk = $pdo->prepare("SELECT id FROM animals WHERE id = ? AND user_id = ?");
    $chk->execute([$animal_id, $userId]);
    if (!$chk->fetch()) {
        sendError('Animal not found.', 404);
    }

    $id = generateId('mr');

    $stmt = $pdo->prepare("
        INSERT INTO milk_records
            (id, animal_id, user_id, record_date,
             session_4am, session_10am, session_4pm, session_9pm, recorded_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
            session_4am  = VALUES(session_4am),
            session_10am = VALUES(session_10am),
            session_4pm  = VALUES(session_4pm),
            session_9pm  = VALUES(session_9pm),
            recorded_by  = VALUES(recorded_by)
    ");
    $stmt->execute([
        $id, $animal_id, $userId, $record_date,
        $session_4am, $session_10am, $session_4pm, $session_9pm,
        $recorded_by ?: null,
    ]);

    sendResponse(true, [
        'animal_id'   => $animal_id,
        'record_date' => $record_date,
    ], 'Milk record saved.');

} else {
    sendError('Method not allowed.', 405);
}
