<?php
// Hostinger / MySQL configuration template.
// 1. In Hostinger hPanel -> Databases -> phpMyAdmin, import database/ramanphone.sql.
// 2. Copy this file to config.php and fill in your database credentials and secret admin_path.
return [
    'db_host' => 'localhost',
    'db_port' => '3306',
    'db_name' => 'ramanphone',
    'db_user' => 'root',
    'db_pass' => '',
    'admin_path' => 'admin',
    'public_url' => '',
    'env' => 'production',
];
