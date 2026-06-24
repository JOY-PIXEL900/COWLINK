<?php
/**
 * CowLink - Shared API Helpers
 * Included by every endpoint. Handles CORS, sessions, JSON responses,
 * input parsing, and small utility functions used across endpoints.
 */

// ---- Error visibility (set to 0 in production) ----
error_reporting(E_ALL);
ini_set('display_errors', 0);

// ---- CORS ----
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

// ---- Sessions ----
if (session_status() === PHP_SESSION_NONE) {
    session_set_cookie_params([
        'lifetime' => 60 * 60 * 24 * 30, // 30 days
        'path'     => '/',
        'samesite' => 'Lax',
    ]);
    session_start();
}

require_once __DIR__ . '/../config/database.php';

/**
 * Send a JSON response and stop execution.
 */
function sendResponse($success, $data = null, $message = '', $code = 200) {
    http_response_code($code);
    $payload = ['success' => $success];
    if ($message !== '') {
        $payload['message'] = $message;
    }
    if ($data !== null) {
        $payload['data'] = $data;
    }
    echo json_encode($payload);
    exit;
}

function sendError($message, $code = 400) {
    sendResponse(false, null, $message, $code);
}

/**
 * Read and decode JSON body of the request.
 */
function getJsonInput() {
    $raw = file_get_contents('php://input');
    if (empty($raw)) {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

/**
 * Require an active session. Halts request with 401 if not logged in.
 * @return int the logged-in user's id
 */
function requireAuth() {
    if (empty($_SESSION['user_id'])) {
        sendError('Not authenticated. Please log in.', 401);
    }
    return (int) $_SESSION['user_id'];
}

/**
 * Generate a unique id string for VARCHAR primary keys.
 */
function generateId($prefix = '') {
    $unique = bin2hex(random_bytes(8));
    return ($prefix !== '' ? $prefix . '_' : '') . $unique;
}

/**
 * Validate an email loosely (optional field, only checked if present).
 */
function isValidEmail($email) {
    return filter_var($email, FILTER_VALIDATE_EMAIL) !== false;
}

/**
 * Validate a 10-digit phone number.
 */
function isValidPhone($phone) {
    return preg_match('/^\d{10}$/', $phone) === 1;
}

/**
 * Validate a 4-digit PIN.
 */
function isValidPin($pin) {
    return preg_match('/^\d{4}$/', $pin) === 1;
}

/**
 * Sanitize a plain string field (trim only — we rely on PDO prepared
 * statements for SQL safety, and escape on output in the frontend).
 */
function cleanStr($value) {
    return is_string($value) ? trim($value) : $value;
}
