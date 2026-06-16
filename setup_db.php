<?php
$env = parse_ini_file(__DIR__ . '/.env');
$host = $env['DB_HOST'] ?? '127.0.0.1';
$db   = $env['DB_NAME'] ?? 'davis_app';
$user = $env['DB_USER'] ?? 'root';
$pass = $env['DB_PASS'] ?? '';
$charset = 'utf8mb4';

// 1. Connect without database to create the DB first
$dsn = "mysql:host=$host;charset=$charset";
$options = [
    PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES   => false,
];

try {
    $pdo = new PDO($dsn, $user, $pass, $options);
    
    // Create database if not exists
    $pdo->exec("CREATE DATABASE IF NOT EXISTS davis_app");
    echo "Database 'davis_app' created or already exists.<br>";
    
    // Select the database
    $pdo->exec("USE davis_app");
    
    // Create settings table
    $sql = "CREATE TABLE IF NOT EXISTS settings (
        `key_name` VARCHAR(50) PRIMARY KEY,
        `key_value` TEXT NOT NULL
    )";
    $pdo->exec($sql);
    echo "Table 'settings' created or already exists.<br>";
    
    // Read the current API key from .env (if it exists) to insert it
    $apiKey = "";
    if (file_exists('.env')) {
        $env = parse_ini_file('.env');
        if (isset($env['GROQ_API_KEY'])) {
            $apiKey = $env['GROQ_API_KEY'];
        }
    }
    
    // If .env didn't have it, set the hardcoded one we know
    if (empty($apiKey)) {
        $apiKey = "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";
    }

    // Insert or update the API key
    $stmt = $pdo->prepare("INSERT INTO settings (`key_name`, `key_value`) VALUES ('groq_api_key', ?) ON DUPLICATE KEY UPDATE `key_value` = ?");
    $stmt->execute([$apiKey, $apiKey]);
    echo "API Key successfully inserted into the database.<br>";
    
    echo "<br><b>Setup Complete!</b> You can now use the database for your application.";

} catch (\PDOException $e) {
    die("Setup failed: " . $e->getMessage());
}
?>
