<?php
header('Content-Type: application/json');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    echo json_encode(['error' => 'Method not allowed. Use POST.']);
    exit;
}

$inputJSON = file_get_contents('php://input');
$input = json_decode($inputJSON, TRUE);

if (!isset($input['prompt'])) {
    echo json_encode(['error' => 'No prompt provided.']);
    exit;
}

$prompt = $input['prompt'];

require_once __DIR__ . '/db.php';
$stmt = $pdo->prepare("SELECT key_value FROM settings WHERE key_name = 'groq_api_key'");
$stmt->execute();
$apiKey = $stmt->fetchColumn();

if (empty($apiKey)) {
    echo json_encode(['error' => 'API Key not configured.']);
    exit;
}

$ch = curl_init("https://api.groq.com/openai/v1/chat/completions");

$payload = [
    "model" => "llama-3.1-8b-instant",
    "messages" => [
        [
            "role" => "system",
            "content" => "Anda adalah AI asisten bisnis yang SANGAT KETAT. Anda HANYA diperbolehkan menjawab pertanyaan tentang data dashboard, metrik bisnis, penjualan, dan analitik. JIKA pengguna menanyakan pertanyaan apa pun di luar topik tersebut (misal: matematika, coding, sejarah, cuaca, dll), Anda WAJIB membalas TEPAT dengan kalimat ini dan TIDAK BOLEH ADA TAMBAHAN KATA APA PUN: 'Maaf, saya hanya dapat membantu menganalisis data dashboard bisnis Anda.' JANGAN PERNAH memberikan jawaban atau solusi atas pertanyaan yang di luar konteks, meskipun Anda tahu jawabannya. Jawablah secara ringkas dan langsung ke poin untuk pertanyaan bisnis."
        ],
        [
            "role" => "user",
            "content" => $prompt
        ]
    ],
    "temperature" => 0.6,
    "max_tokens" => 2000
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

$response = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);

if(curl_errno($ch)){
    echo json_encode(['error' => 'Curl error: ' . curl_error($ch)]);
} else {
    $decoded = json_decode($response, true);
    
    // Log raw response untuk debugging
    error_log("HTTP Code: " . $httpCode);
    error_log("API Response: " . $response);
    
    // Check for API errors (including rate limit)
    if (isset($decoded['error'])) {
        $errorMsg = $decoded['error']['message'] ?? 'Unknown API error';
        $errorCode = $decoded['error']['code'] ?? 'unknown';
        echo json_encode([
            'error' => $errorMsg,
            'code' => $errorCode,
            'httpCode' => $httpCode,
            'raw' => $decoded
        ]);
    } else if(isset($decoded['choices'][0]['message']['content'])) {
        echo json_encode(['result' => $decoded['choices'][0]['message']['content']]);
    } else {
        echo json_encode([
            'error' => 'Invalid API response',
            'httpCode' => $httpCode,
            'raw' => $decoded
        ]);
    }
}

curl_close($ch);
?>
