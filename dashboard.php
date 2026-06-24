<?php
/**
 * CowLink - dashboard.php
 * GET: Aggregate stats + alerts for the dashboard home screen.
 */

require_once __DIR__ . '/../config/helpers.php';

$userId = requireAuth();
$pdo = getDbConnection();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    sendError('Method not allowed.', 405);
}

$today = date('Y-m-d');

// ---- Herd counts ----
$stmt = $pdo->prepare('SELECT type, COUNT(*) AS cnt FROM animals WHERE user_id = ? GROUP BY type');
$stmt->execute([$userId]);
$counts = ['cow' => 0, 'calf' => 0];
foreach ($stmt->fetchAll() as $r) {
    $counts[$r['type']] = (int) $r['cnt'];
}

// ---- Today's milk production ----
$stmt = $pdo->prepare(
    'SELECT
        COALESCE(SUM(session_4am),0)  AS s4am,
        COALESCE(SUM(session_10am),0) AS s10am,
        COALESCE(SUM(session_4pm),0)  AS s4pm,
        COALESCE(SUM(session_9pm),0)  AS s9pm
     FROM milk_records WHERE user_id = ? AND record_date = ?'
);
$stmt->execute([$userId, $today]);
$milk = $stmt->fetch();
$todayMilk = round(
    (float) $milk['s4am'] + (float) $milk['s10am'] + (float) $milk['s4pm'] + (float) $milk['s9pm'], 2
);

$sessions = [
    ['key' => '4am',  'label' => '4:00 AM', 'liters' => (float) $milk['s4am'],  'done' => (float) $milk['s4am'] > 0],
    ['key' => '10am', 'label' => '10:00 AM','liters' => (float) $milk['s10am'], 'done' => (float) $milk['s10am'] > 0],
    ['key' => '4pm',  'label' => '4:00 PM', 'liters' => (float) $milk['s4pm'],  'done' => (float) $milk['s4pm'] > 0],
    ['key' => '9pm',  'label' => '9:00 PM', 'liters' => (float) $milk['s9pm'],  'done' => (float) $milk['s9pm'] > 0],
];

// ---- Today's revenue (milk price x today's litres) ----
$stmt = $pdo->prepare('SELECT milk_price_per_liter FROM farm_settings WHERE user_id = ?');
$stmt->execute([$userId]);
$settingsRow = $stmt->fetch();
$pricePerLiter = $settingsRow ? (float) $settingsRow['milk_price_per_liter'] : 120.0;
$todayRevenue = round($todayMilk * $pricePerLiter, 2);

// ---- Alerts ----
$alerts = [];

// Sick animals
$stmt = $pdo->prepare("SELECT id, name, tag FROM animals WHERE user_id = ? AND status = 'Sick'");
$stmt->execute([$userId]);
foreach ($stmt->fetchAll() as $a) {
    $alerts[] = [
        'type'    => 'sick',
        'severity' => 'high',
        'message' => "{$a['name']} (Tag #{$a['tag']}) is marked sick and may need veterinary attention.",
        'animal_id' => $a['id'],
    ];
}

// Overdue tasks
$stmt = $pdo->prepare(
    'SELECT id, description, due_date FROM tasks WHERE user_id = ? AND is_completed = 0 AND due_date < ?'
);
$stmt->execute([$userId, $today]);
foreach ($stmt->fetchAll() as $t) {
    $alerts[] = [
        'type'    => 'overdue_task',
        'severity' => 'medium',
        'message' => "Task overdue: \"{$t['description']}\" was due {$t['due_date']}.",
        'task_id' => $t['id'],
    ];
}

// Upcoming calving (due within next 14 days)
$soon = date('Y-m-d', strtotime('+14 days'));
$stmt = $pdo->prepare(
    "SELECT b.due_date, a.id AS animal_id, a.name, a.tag
     FROM breeding_records b
     JOIN animals a ON a.id = b.animal_id
     WHERE b.user_id = ? AND b.result = 'Positive' AND b.due_date BETWEEN ? AND ?
     ORDER BY b.due_date ASC"
);
$stmt->execute([$userId, $today, $soon]);
foreach ($stmt->fetchAll() as $b) {
    $alerts[] = [
        'type'    => 'upcoming_calving',
        'severity' => 'low',
        'message' => "{$b['name']} (Tag #{$b['tag']}) is due to calve on {$b['due_date']}.",
        'animal_id' => $b['animal_id'],
    ];
}

// Low milk production warning — compare today's total vs 7-day average per cow
$stmt = $pdo->prepare(
    "SELECT COALESCE(AVG(daily_total), 0) AS avg_total FROM (
        SELECT record_date, SUM(session_4am+session_10am+session_4pm+session_9pm) AS daily_total
        FROM milk_records
        WHERE user_id = ? AND record_date BETWEEN DATE_SUB(?, INTERVAL 7 DAY) AND DATE_SUB(?, INTERVAL 1 DAY)
        GROUP BY record_date
    ) t"
);
$stmt->execute([$userId, $today, $today]);
$avgRow = $stmt->fetch();
$avgTotal = (float) $avgRow['avg_total'];

if ($avgTotal > 0 && $todayMilk > 0 && $todayMilk < $avgTotal * 0.8) {
    $dropPct = round((1 - ($todayMilk / $avgTotal)) * 100);
    $alerts[] = [
        'type'    => 'low_production',
        'severity' => 'medium',
        'message' => "Today's milk production ({$todayMilk} L) is {$dropPct}% below your 7-day average ({$avgTotal} L).",
    ];
}

sendResponse(true, [
    'farm_name'      => $_SESSION['farm_name'] ?? '',
    'full_name'      => $_SESSION['full_name'] ?? '',
    'date'           => $today,
    'total_cows'     => $counts['cow'],
    'total_calves'   => $counts['calf'],
    'today_milk_liters' => $todayMilk,
    'today_revenue'  => $todayRevenue,
    'milk_price_per_liter' => $pricePerLiter,
    'sessions'       => $sessions,
    'alerts'         => $alerts,
]);
