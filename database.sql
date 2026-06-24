-- =====================================================
-- CowLink - Dairy Farm Management System
-- Database Schema
-- =====================================================

CREATE DATABASE IF NOT EXISTS cowlink CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE cowlink;

-- ---------------------------------------------------
-- Users Table
-- ---------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE,
    phone VARCHAR(20) UNIQUE,
    farm_name VARCHAR(100) NOT NULL,
    pin_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ---------------------------------------------------
-- Animals Table
-- ---------------------------------------------------
CREATE TABLE IF NOT EXISTS animals (
    id VARCHAR(50) PRIMARY KEY,
    user_id INT NOT NULL,
    name VARCHAR(100) NOT NULL,
    tag VARCHAR(50) NOT NULL,
    type ENUM('cow', 'calf') DEFAULT 'cow',
    gender ENUM('male', 'female') DEFAULT 'female',
    breed VARCHAR(50),
    dob DATE,
    pen VARCHAR(50),
    lactation INT DEFAULT 0,
    rfid VARCHAR(50),
    dam_tag VARCHAR(50),
    sire_name VARCHAR(100),
    status VARCHAR(50),
    statuses JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE KEY unique_tag_per_user (user_id, tag)
) ENGINE=InnoDB;

-- ---------------------------------------------------
-- Milk Records Table
-- ---------------------------------------------------
CREATE TABLE IF NOT EXISTS milk_records (
    id VARCHAR(50) PRIMARY KEY,
    animal_id VARCHAR(50) NOT NULL,
    user_id INT NOT NULL,
    record_date DATE NOT NULL,
    session_4am DECIMAL(5,2) DEFAULT 0,
    session_10am DECIMAL(5,2) DEFAULT 0,
    session_4pm DECIMAL(5,2) DEFAULT 0,
    session_9pm DECIMAL(5,2) DEFAULT 0,
    recorded_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (animal_id) REFERENCES animals(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE KEY unique_milk_record (animal_id, record_date)
) ENGINE=InnoDB;

-- ---------------------------------------------------
-- Health Records Table
-- ---------------------------------------------------
CREATE TABLE IF NOT EXISTS health_records (
    id VARCHAR(50) PRIMARY KEY,
    animal_id VARCHAR(50) NOT NULL,
    user_id INT NOT NULL,
    type VARCHAR(50),
    diagnosis VARCHAR(200),
    drug VARCHAR(100),
    dosage VARCHAR(50),
    route VARCHAR(50),
    record_date DATE,
    vet VARCHAR(100),
    withdrawal_days INT DEFAULT 0,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (animal_id) REFERENCES animals(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------
-- Breeding Records Table
-- ---------------------------------------------------
CREATE TABLE IF NOT EXISTS breeding_records (
    id VARCHAR(50) PRIMARY KEY,
    animal_id VARCHAR(50) NOT NULL,
    user_id INT NOT NULL,
    event VARCHAR(50),
    sire VARCHAR(100),
    event_date DATE,
    result VARCHAR(50),
    due_date DATE,
    technician VARCHAR(100),
    signs TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (animal_id) REFERENCES animals(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------
-- Transactions Table
-- ---------------------------------------------------
CREATE TABLE IF NOT EXISTS transactions (
    id VARCHAR(50) PRIMARY KEY,
    user_id INT NOT NULL,
    type ENUM('income', 'expense') NOT NULL,
    category VARCHAR(50),
    description TEXT,
    amount DECIMAL(10,2) NOT NULL,
    transaction_date DATE NOT NULL,
    reference_number VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------
-- Tasks Table
-- ---------------------------------------------------
CREATE TABLE IF NOT EXISTS tasks (
    id VARCHAR(50) PRIMARY KEY,
    user_id INT NOT NULL,
    description TEXT NOT NULL,
    assigned_to VARCHAR(100),
    priority ENUM('high', 'med', 'low') DEFAULT 'med',
    due_date DATE,
    is_completed TINYINT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------
-- Settings Table
-- ---------------------------------------------------
CREATE TABLE IF NOT EXISTS farm_settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL UNIQUE,
    milk_price_per_liter DECIMAL(10,2) DEFAULT 120.00,
    currency VARCHAR(3) DEFAULT 'KES',
    notification_enabled TINYINT DEFAULT 1,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------
-- Helpful indexes
-- ---------------------------------------------------
CREATE INDEX idx_animals_user ON animals(user_id);
CREATE INDEX idx_milk_user_date ON milk_records(user_id, record_date);
CREATE INDEX idx_milk_animal_date ON milk_records(animal_id, record_date);
CREATE INDEX idx_health_user ON health_records(user_id);
CREATE INDEX idx_breeding_user ON breeding_records(user_id);
CREATE INDEX idx_transactions_user_date ON transactions(user_id, transaction_date);
CREATE INDEX idx_tasks_user ON tasks(user_id, is_completed);
