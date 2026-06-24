<?php
/**
 * CowLink - transactions.php
 * Financial transactions (income/expense).
 *
 * GET  /transactions.php?month=YYYY-MM   -> transactions + summary for that month (defaults to current month)
 * POST /transactions.php                 -> create a new transaction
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
    $month = $_GET['month'] ?? date('Y-m');
    if (!preg_match('/^\d{4}-\d{2}$/', $month)) {
        sendError('Invalid month format. Use YYYY-MM.');
    }

    $stmt = $pdo->prepare(
        "SELECT * FROM transactions
         WHERE user_id = ? AND DATE_FORMAT(transaction_date, '%Y-%m') = ?
         ORDER BY transaction_date DESC, created_at DESC"
    );
    $stmt->execute([$userId, $month]);
    $transactions = $stmt->fetchAll();

    $income = 0.0;
    $expense = 0.0;
    foreach ($transactions as $t) {
        if ($t['type'] === 'income') {
            $income += (float) $t['amount'];
        } else {
            $expense += (float) $t['amount'];
        }
    }

    sendResponse(true, [
        'month'        => $month,
        'transactions' => $transactions,
        'summary'      => [
            'total_income'  => round($income, 2),
            'total_expense' => round($expense, 2),
            'net_profit'    => round($income - $expense, 2),
        ],
    ]);
}

function handleCreate($pdo, $userId) {
    $input = getJsonInput();

    $type = cleanStr($input['type'] ?? '');
    $category = cleanStr($input['category'] ?? '');
    $description = cleanStr($input['description'] ?? '');
    $amount = $input['amount'] ?? null;
    $date = cleanStr($input['date'] ?? date('Y-m-d'));
    $reference = cleanStr($input['reference_number'] ?? '');

    if (!in_array($type, ['income', 'expense'], true)) {
        sendError('Type must be either "income" or "expense".');
    }
    if ($category === '') {
        sendError('Category is required.');
    }
    if (!is_numeric($amount) || (float) $amount <= 0) {
        sendError('Amount must be a positive number.');
    }

    $id = generateId('txn');
    $stmt = $pdo->prepare(
        'INSERT INTO transactions (id, user_id, type, category, description, amount, transaction_date, reference_number)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        $id, $userId, $type, $category,
        $description ?: null, (float) $amount, $date, $reference ?: null,
    ]);

    $stmt = $pdo->prepare('SELECT * FROM transactions WHERE id = ?');
    $stmt->execute([$id]);

    sendResponse(true, $stmt->fetch(), 'Transaction recorded.', 201);
}
