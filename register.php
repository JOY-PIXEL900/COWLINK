<?php
/**
 * CowLink - register.php
 * POST: Register a new farmer account.
 *
 * Body JSON:
 * {
 *   "full_name": "Jane Wanjiru",
 *   "farm_name": "Green Hills Dairy",
 *   "email": "jane@example.com",   // optional
 *   "phone": "0712345678",          // optional, 10 digits
 *   "pin": "1234"                   // required, 4 digits
 * }
 */

require_once __DIR__ . '/../config/helpers.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    sendError('Method not allowed. Use POST.', 405);
}

$input = getJsonInput();

$fullName = cleanStr($input['full_name'] ?? '');
$farmName = cleanStr($input['farm_name'] ?? '');
$email    = cleanStr($input['email'] ?? '');
$phone    = cleanStr($input['phone'] ?? '');
$pin      = cleanStr($input['pin'] ?? '');

// ---- Validation ----
if ($fullName === '') {
    sendError('Full name is required.');
}
if ($farmName === '') {
    sendError('Farm name is required.');
}
if (!isValidPin($pin)) {
    sendError('PIN must be exactly 4 digits.');
}
if ($email !== '' && !isValidEmail($email)) {
    sendError('Email address is not valid.');
}
if ($phone !== '' && !isValidPhone($phone)) {
    sendError('Phone number must be exactly 10 digits.');
}
if ($email === '' && $phone === '') {
    sendError('Please provide an email address or phone number so you can log in.');
}

$pdo = getDbConnection();

// ---- Uniqueness checks ----
if ($email !== '') {
    $stmt = $pdo->prepare('SELECT id FROM users WHERE email = ?');
    $stmt->execute([$email]);
    if ($stmt->fetch()) {
        sendError('An account with this email already exists.');
    }
}
if ($phone !== '') {
    $stmt = $pdo->prepare('SELECT id FROM users WHERE phone = ?');
    $stmt->execute([$phone]);
    if ($stmt->fetch()) {
        sendError('An account with this phone number already exists.');
    }
}

$pinHash = password_hash($pin, PASSWORD_DEFAULT);

try {
    $pdo->beginTransaction();

    $stmt = $pdo->prepare(
        'INSERT INTO users (full_name, email, phone, farm_name, pin_hash) VALUES (?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        $fullName,
        $email !== '' ? $email : null,
        $phone !== '' ? $phone : null,
        $farmName,
        $pinHash,
    ]);

    $userId = (int) $pdo->lastInsertId();

    // Create default farm settings row
    $stmt = $pdo->prepare(
        'INSERT INTO farm_settings (user_id, milk_price_per_liter, currency) VALUES (?, 120.00, "KES")'
    );
    $stmt->execute([$userId]);

    $pdo->commit();
} catch (Exception $e) {
    $pdo->rollBack();
    sendError('Registration failed. Please try again.', 500);
}

// Auto-login after registration
$_SESSION['user_id']   = $userId;
$_SESSION['farm_name'] = $farmName;
$_SESSION['full_name'] = $fullName;

sendResponse(true, [
    'id'        => $userId,
    'full_name' => $fullName,
    'farm_name' => $farmName,
    'email'     => $email,
    'phone'     => $phone,
], 'Account created successfully.', 201);
