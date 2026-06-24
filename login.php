<?php
/**
 * CowLink - login.php
 * POST: Log in using Email OR Phone Number plus 4-digit PIN.
 *
 * Body JSON:
 * {
 *   "identifier": "jane@example.com" | "0712345678",
 *   "pin": "1234"
 * }
 */

require_once __DIR__ . '/../config/helpers.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    sendError('Method not allowed. Use POST.', 405);
}

$input = getJsonInput();

$identifier = cleanStr($input['identifier'] ?? '');
$pin        = cleanStr($input['pin'] ?? '');

if ($identifier === '' || $pin === '') {
    sendError('Please enter your email or phone number, and your PIN.');
}

$pdo = getDbConnection();

$stmt = $pdo->prepare('SELECT * FROM users WHERE email = ? OR phone = ? LIMIT 1');
$stmt->execute([$identifier, $identifier]);
$user = $stmt->fetch();

if (!$user || !password_verify($pin, $user['pin_hash'])) {
    sendError('Invalid credentials. Please check your details and PIN.', 401);
}

$_SESSION['user_id']   = (int) $user['id'];
$_SESSION['farm_name'] = $user['farm_name'];
$_SESSION['full_name'] = $user['full_name'];

sendResponse(true, [
    'id'        => (int) $user['id'],
    'full_name' => $user['full_name'],
    'farm_name' => $user['farm_name'],
    'email'     => $user['email'],
    'phone'     => $user['phone'],
], 'Login successful.');
