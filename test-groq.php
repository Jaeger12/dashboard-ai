<?php
// Test script untuk debugging Groq API

require_once __DIR__ . '/db.php';
$stmt = $pdo->prepare("SELECT key_value FROM settings WHERE key_name = 'groq_api_key'");
$stmt->execute();
$apiKey = $stmt->fetchColumn();
$model = "llama-3.1-8b-instant";

$ch = curl_init("https://api.groq.com/openai/v1/chat/completions");

$payload = [
    "model" => $model,
    "messages" => [
        [
            "role" => "system",
            "content" => "Anda adalah AI asisten bisnis yang SANGAT KETAT. Anda HANYA diperbolehkan menjawab pertanyaan tentang data dashboard, metrik bisnis, penjualan, dan analitik. JIKA pengguna menanyakan pertanyaan apa pun di luar topik tersebut (misal: matematika, coding, sejarah, cuaca, dll), Anda WAJIB membalas TEPAT dengan kalimat ini dan TIDAK BOLEH ADA TAMBAHAN KATA APA PUN: 'Maaf, saya hanya dapat membantu menganalisis data dashboard bisnis Anda.' JANGAN PERNAH memberikan jawaban atau solusi atas pertanyaan yang di luar konteks, meskipun Anda tahu jawabannya. Jawablah secara ringkas dan langsung ke poin untuk pertanyaan bisnis."
        ],
        [
            "role" => "user",
            "content" => "Apa itu business intelligence?"
        ]
    ],
    "temperature" => 0.6,
    "max_tokens" => 500
];

curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
curl_setopt($ch, CURLOPT_HTTPHEADER, [
    'Content-Type: application/json',
    'Authorization: Bearer ' . $apiKey
]);

curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 0);
curl_setopt($ch, CURLOPT_TIMEOUT, 30);

$response = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
$curlError = curl_error($ch);

curl_close($ch);

echo "<h2>Groq API Test Result</h2>";
echo "<p><strong>HTTP Code:</strong> " . $httpCode . "</p>";
echo "<p><strong>Model:</strong> " . $model . "</p>";
echo "<p><strong>Curl Error:</strong> " . ($curlError ?: "None") . "</p>";
echo "<hr>";
echo "<h3>Response:</h3>";
echo "<pre>" . htmlspecialchars($response) . "</pre>";

$decoded = json_decode($response, true);
echo "<hr>";
echo "<h3>Decoded JSON:</h3>";
echo "<pre>" . json_encode($decoded, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE) . "</pre>";
?>
