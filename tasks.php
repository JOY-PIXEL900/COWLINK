<?php
/**
 * CowLink - tasks.php
 * Task management.
 *
 * GET    /tasks.php          -> all tasks (pending first, then completed)
 * POST   /tasks.php          -> create a new task
 * PUT    /tasks.php?id=xxx   -> update a task (e.g. mark complete, edit fields)
 * DELETE /tasks.php?id=xxx   -> delete a single task
 * DELETE /tasks.php?all=true -> delete ALL tasks for this user
 */

require_once __DIR__ . '/../config/helpers.php';

$userId = requireAuth();
$pdo = getDbConnection();
$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {
    case 'GET':
        handleGet($pdo, $userId);
        break;
    case 'POST':
        handleCreate($pdo, $userId);
        break;
    case 'PUT':
        handleUpdate($pdo, $userId);
        break;
    case 'DELETE':
        handleDelete($pdo, $userId);
        break;
    default:
        sendError('Method not allowed.', 405);
}

function handleGet($pdo, $userId) {
    $stmt = $pdo->prepare(
        'SELECT * FROM tasks WHERE user_id = ?
         ORDER BY is_completed ASC, (due_date IS NULL) ASC, due_date ASC,
                  CASE priority WHEN "high" THEN 0 WHEN "med" THEN 1 ELSE 2 END ASC'
    );
    $stmt->execute([$userId]);
    $tasks = $stmt->fetchAll();

    foreach ($tasks as &$t) {
        $t['is_completed'] = (bool) $t['is_completed'];
        $t['is_overdue'] = !$t['is_completed'] && !empty($t['due_date']) && $t['due_date'] < date('Y-m-d');
    }

    sendResponse(true, $tasks);
}

function handleCreate($pdo, $userId) {
    $input = getJsonInput();

    $description = cleanStr($input['description'] ?? '');
    $assignedTo  = cleanStr($input['assigned_to'] ?? '');
    $priority    = cleanStr($input['priority'] ?? 'med');
    $dueDate     = cleanStr($input['due_date'] ?? '');

    if ($description === '') {
        sendError('Task description is required.');
    }
    if (!in_array($priority, ['high', 'med', 'low'], true)) {
        $priority = 'med';
    }

    $id = generateId('tsk');
    $stmt = $pdo->prepare(
        'INSERT INTO tasks (id, user_id, description, assigned_to, priority, due_date, is_completed)
         VALUES (?, ?, ?, ?, ?, ?, 0)'
    );
    $stmt->execute([$id, $userId, $description, $assignedTo ?: null, $priority, $dueDate ?: null]);

    $stmt = $pdo->prepare('SELECT * FROM tasks WHERE id = ?');
    $stmt->execute([$id]);
    $task = $stmt->fetch();
    $task['is_completed'] = false;

    sendResponse(true, $task, 'Task created.', 201);
}

function handleUpdate($pdo, $userId) {
    $id = $_GET['id'] ?? null;
    if (!$id) {
        sendError('Task id is required.');
    }

    $stmt = $pdo->prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?');
    $stmt->execute([$id, $userId]);
    $task = $stmt->fetch();
    if (!$task) {
        sendError('Task not found.', 404);
    }

    $input = getJsonInput();

    $description = array_key_exists('description', $input) ? cleanStr($input['description']) : $task['description'];
    $assignedTo  = array_key_exists('assigned_to', $input) ? cleanStr($input['assigned_to']) : $task['assigned_to'];
    $priority    = array_key_exists('priority', $input) ? cleanStr($input['priority']) : $task['priority'];
    $dueDate     = array_key_exists('due_date', $input) ? cleanStr($input['due_date']) : $task['due_date'];
    $isCompleted = array_key_exists('is_completed', $input) ? (int) (bool) $input['is_completed'] : $task['is_completed'];

    if ($description === '') {
        sendError('Task description is required.');
    }
    if (!in_array($priority, ['high', 'med', 'low'], true)) {
        $priority = $task['priority'];
    }

    $stmt = $pdo->prepare(
        'UPDATE tasks SET description = ?, assigned_to = ?, priority = ?, due_date = ?, is_completed = ?
         WHERE id = ? AND user_id = ?'
    );
    $stmt->execute([$description, $assignedTo ?: null, $priority, $dueDate ?: null, $isCompleted, $id, $userId]);

    $stmt = $pdo->prepare('SELECT * FROM tasks WHERE id = ?');
    $stmt->execute([$id]);
    $updated = $stmt->fetch();
    $updated['is_completed'] = (bool) $updated['is_completed'];

    sendResponse(true, $updated, 'Task updated.');
}

function handleDelete($pdo, $userId) {
    // Check if we're deleting ALL tasks or just one
    $all = $_GET['all'] ?? null;
    
    if ($all === 'true' || $all === '1') {
        // Delete ALL tasks for this user
        $stmt = $pdo->prepare('DELETE FROM tasks WHERE user_id = ?');
        $stmt->execute([$userId]);
        
        $count = $stmt->rowCount();
        sendResponse(true, null, "All tasks deleted. ({$count} tasks removed)");
    }
    
    // Delete a single task by ID
    $id = $_GET['id'] ?? null;
    if (!$id) {
        sendError('Task id is required.');
    }

    $stmt = $pdo->prepare('DELETE FROM tasks WHERE id = ? AND user_id = ?');
    $stmt->execute([$id, $userId]);

    if ($stmt->rowCount() === 0) {
        sendError('Task not found.', 404);
    }

    sendResponse(true, null, 'Task deleted.');
}