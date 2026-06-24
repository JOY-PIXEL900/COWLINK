<?php
/**
 * CowLink - settings.php
 * GET:  current farm settings
 * POST: update farm settings (milk price, notifications)
 */

require_once __DIR__ . '/../config/helpers.php';

$userId = requireAuth();
$pdo = getDbConnection();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $stmt = $pdo->prepare('SELECT * FROM farm_settings WHERE user_id = ?');
    $stmt->execute([$userId]);
    $settings = $stmt->fetch();

    if (!$settings) {
        // Create defaults if missing for any reason
        $stmt = $pdo->prepare(
            'INSERT INTO farm_settings (user_id, milk_price_per_liter, currency) VALUES (?, 120.00, "KES")'
        );
        $stmt->execute([$userId]);
        $stmt = $pdo->prepare('SELECT * FROM farm_settings WHERE user_id = ?');
        $stmt->execute([$userId]);
        $settings = $stmt->fetch();
    }

    $settings['milk_price_per_liter'] = (float) $settings['milk_price_per_liter'];
    $settings['notification_enabled'] = (bool) $settings['notification_enabled'];

    sendResponse(true, $settings);
} elseif ($method === 'POST') {
    $input = getJsonInput();

    $price = $input['milk_price_per_liter'] ?? null;
    $notif = $input['notification_enabled'] ?? null;

    if ($price !== null && (!is_numeric($price) || (float) $price < 0)) {
        sendError('Milk price must be a positive number.');
    }

    $stmt = $pdo->prepare('SELECT id FROM farm_settings WHERE user_id = ?');
    $stmt->execute([$userId]);
    if (!$stmt->fetch()) {
        $stmt = $pdo->prepare(
            'INSERT INTO farm_settings (user_id, milk_price_per_liter, currency) VALUES (?, 120.00, "KES")'
        );
        $stmt->execute([$userId]);
    }

    $fields = [];
    $params = [];
    if ($price !== null) {
        $fields[] = 'milk_price_per_liter = ?';
        $params[] = (float) $price;
    }
    if ($notif !== null) {
        $fields[] = 'notification_enabled = ?';
        $params[] = (int) (bool) $notif;
    }

    if (!empty($fields)) {
        $params[] = $userId;
        $stmt = $pdo->prepare('UPDATE farm_settings SET ' . implode(', ', $fields) . ' WHERE user_id = ?');
        $stmt->execute($params);
    }

    $stmt = $pdo->prepare('SELECT * FROM farm_settings WHERE user_id = ?');
    $stmt->execute([$userId]);
    $settings = $stmt->fetch();
    $settings['milk_price_per_liter'] = (float) $settings['milk_price_per_liter'];
    $settings['notification_enabled'] = (bool) $settings['notification_enabled'];

    sendResponse(true, $settings, 'Settings updated.');
} else {
    sendError('Method not allowed.', 405);
}
