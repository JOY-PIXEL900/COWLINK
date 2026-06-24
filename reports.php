<?php
/**
 * CowLink - reports.php
 * GET /reports.php?period=daily|weekly|monthly&date=YYYY-MM-DD
 *
 * Returns a comprehensive report covering herd, milk, finance, health,
 * breeding, and task completion for the requested period.
 */

require_once __DIR__ . '/../config/helpers.php';

$userId = requireAuth();
$pdo = getDbConnection();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    sendError('Method not allowed.', 405);
}

$period = $_GET['period'] ?? 'daily';
$anchor = $_GET['date'] ?? date('Y-m-d');

if (!in_array($period, ['daily', 'weekly', 'monthly'], true)) {
    sendError('Period must be daily, weekly, or monthly.');
}

try {
    $anchorDt = new DateTime($anchor);
} catch (Exception $e) {
    sendError('Invalid date.');
}

switch ($period) {
    case 'daily':
        $start = $anchorDt->format('Y-m-d');
        $end = $start;
        break;
    case 'weekly':
        $start = (clone $anchorDt)->modify('-6 days')->format('Y-m-d');
        $end = $anchorDt->format('Y-m-d');
        break;
    case 'monthly':
        $start = $anchorDt->format('Y-m-01');
        $end = $anchorDt->format('Y-m-t');
        break;
}

// ---- Herd overview ----
$stmt = $pdo->prepare('SELECT type, status, COUNT(*) AS cnt FROM animals WHERE user_id = ? GROUP BY type, status');
$stmt->execute([$userId]);
$herdBreakdown = $stmt->fetchAll();

$stmt = $pdo->prepare('SELECT COUNT(*) AS cnt FROM animals WHERE user_id = ?');
$stmt->execute([$userId]);
$totalAnimals = (int) $stmt->fetch()['cnt'];

// ---- Milk production analysis ----
$stmt = $pdo->prepare(
    "SELECT record_date, SUM(session_4am+session_10am+session_4pm+session_9pm) AS daily_total
     FROM milk_records
     WHERE user_id = ? AND record_date BETWEEN ? AND ?
     GROUP BY record_date ORDER BY record_date ASC"
);
$stmt->execute([$userId, $start, $end]);
$milkByDay = $stmt->fetchAll();
$totalMilk = array_sum(array_map(fn($r) => (float) $r['daily_total'], $milkByDay));
$avgMilk = count($milkByDay) > 0 ? round($totalMilk / count($milkByDay), 2) : 0;

// ---- Financial summary ----
$stmt = $pdo->prepare(
    "SELECT type, SUM(amount) AS total FROM transactions
     WHERE user_id = ? AND transaction_date BETWEEN ? AND ? GROUP BY type"
);
$stmt->execute([$userId, $start, $end]);
$finRows = $stmt->fetchAll();
$income = 0.0;
$expense = 0.0;
foreach ($finRows as $r) {
    if ($r['type'] === 'income') $income = (float) $r['total'];
    else $expense = (float) $r['total'];
}

// ---- Health statistics ----
$stmt = $pdo->prepare(
    "SELECT type, COUNT(*) AS cnt FROM health_records
     WHERE user_id = ? AND record_date BETWEEN ? AND ? GROUP BY type"
);
$stmt->execute([$userId, $start, $end]);
$healthBreakdown = $stmt->fetchAll();

// ---- Breeding statistics ----
$stmt = $pdo->prepare(
    "SELECT event, result, COUNT(*) AS cnt FROM breeding_records
     WHERE user_id = ? AND event_date BETWEEN ? AND ? GROUP BY event, result"
);
$stmt->execute([$userId, $start, $end]);
$breedingBreakdown = $stmt->fetchAll();

// ---- Task completion ----
$stmt = $pdo->prepare(
    "SELECT is_completed, COUNT(*) AS cnt FROM tasks
     WHERE user_id = ? AND due_date BETWEEN ? AND ? GROUP BY is_completed"
);
$stmt->execute([$userId, $start, $end]);
$taskRows = $stmt->fetchAll();
$tasksCompleted = 0;
$tasksPending = 0;
foreach ($taskRows as $r) {
    if ((int) $r['is_completed'] === 1) $tasksCompleted = (int) $r['cnt'];
    else $tasksPending = (int) $r['cnt'];
}
$taskTotal = $tasksCompleted + $tasksPending;
$completionRate = $taskTotal > 0 ? round(($tasksCompleted / $taskTotal) * 100, 1) : 0;

sendResponse(true, [
    'period' => $period,
    'range'  => ['start' => $start, 'end' => $end],
    'herd' => [
        'total_animals' => $totalAnimals,
        'breakdown'     => $herdBreakdown,
    ],
    'milk' => [
        'by_day'      => $milkByDay,
        'total_liters'=> round($totalMilk, 2),
        'avg_daily_liters' => $avgMilk,
    ],
    'finance' => [
        'total_income'  => round($income, 2),
        'total_expense' => round($expense, 2),
        'net_profit'    => round($income - $expense, 2),
    ],
    'health' => [
        'breakdown' => $healthBreakdown,
    ],
    'breeding' => [
        'breakdown' => $breedingBreakdown,
    ],
    'tasks' => [
        'completed' => $tasksCompleted,
        'pending'   => $tasksPending,
        'completion_rate_pct' => $completionRate,
    ],
]);
