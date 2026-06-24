<?php
/**
 * CowLink - logout.php
 * GET: Destroy the current session.
 */

require_once __DIR__ . '/../config/helpers.php';

$_SESSION = [];
if (ini_get('session.use_cookies')) {
    $params = session_get_cookie_params();
    setcookie(session_name(), '', time() - 42000,
        $params['path'], $params['domain'], $params['secure'], $params['httponly']
    );
}
session_destroy();

sendResponse(true, null, 'Logged out successfully.');
