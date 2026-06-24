<?php
// =====================================================
// CowLink — Reset All Farm Data Endpoint
// POST /api/endpoints/reset.php
// Deletes all records for the currently logged-in user.
// =====================================================

require_once __DIR__ . '/../config/helpers.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    sendError('Method not allowed.', 405);
}

$userId = requireAuth();
$pdo    = getDbConnection();

// Tables in dependency order — children before parents
$tables = [
    'milk_records',
    'health_records',
    'breeding_records',
    'transactions',
    'tasks',
    'animals',
    'farm_settings',
];

try {
    $pdo->beginTransaction();

    foreach ($tables as $table) {
        // Check the table exists before trying to delete from it
        $check = $pdo->query("SHOW TABLES LIKE '{$table}'")->fetch();
        if (!$check) continue;

        $stmt = $pdo->prepare("DELETE FROM `{$table}` WHERE user_id = ?");
        $stmt->execute([$userId]);
    }

    $pdo->commit();
    sendResponse(true, null, 'All farm data has been reset successfully.');

} catch (Exception $e) {
    $pdo->rollBack();
    sendError('Reset failed: ' . $e->getMessage());
}
