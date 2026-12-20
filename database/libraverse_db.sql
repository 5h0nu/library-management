-- MariaDB dump 10.19  Distrib 10.4.32-MariaDB, for Win64 (AMD64)
--
-- Host: localhost    Database: libraverse_db
-- ------------------------------------------------------
-- Server version	10.4.32-MariaDB

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Current Database: `libraverse_db`
--

CREATE DATABASE /*!32312 IF NOT EXISTS*/ `libraverse_db` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci */;

USE `libraverse_db`;

--
-- Table structure for table `activity_logs`
--

DROP TABLE IF EXISTS `activity_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `activity_logs` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `actor_type` enum('student','admin','system') NOT NULL DEFAULT 'system',
  `actor_id` varchar(64) NOT NULL,
  `action` varchar(80) NOT NULL,
  `details` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_activity_created` (`created_at`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `activity_logs`
--

LOCK TABLES `activity_logs` WRITE;
/*!40000 ALTER TABLE `activity_logs` DISABLE KEYS */;
INSERT INTO `activity_logs` (`id`, `actor_type`, `actor_id`, `action`, `details`, `created_at`) VALUES (1,'system','SEED','INIT_DATABASE','Seeded two-floor LIBRAVERSE MySQL database with 86 seats and 40 books.','2026-12-17 19:39:25');
/*!40000 ALTER TABLE `activity_logs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `admins`
--

DROP TABLE IF EXISTS `admins`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `admins` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `admin_code` varchar(32) NOT NULL,
  `email` varchar(160) NOT NULL,
  `full_name` varchar(120) NOT NULL,
  `title` varchar(120) NOT NULL DEFAULT 'Librarian',
  `password_hash` varchar(255) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `admin_code` (`admin_code`),
  UNIQUE KEY `email` (`email`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `admins`
--

LOCK TABLES `admins` WRITE;
/*!40000 ALTER TABLE `admins` DISABLE KEYS */;
INSERT INTO `admins` (`id`, `admin_code`, `email`, `full_name`, `title`, `password_hash`, `created_at`) VALUES (1,'ADM001','admin@libraverse.edu','Dr. Elena Vance','Chief University Librarian','92a5492d2d911ce3066a88a1340bb2ae:ac24f5f7257a1a4a8e606c34ef0679c91eb13c03edc291390b828f23e4ebafcdb4d464a978e4eef85e9460d9974800c206c52e3b092fb90997cbff21213cf9a4','2026-12-17 19:39:25');
/*!40000 ALTER TABLE `admins` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `book_categories`
--

DROP TABLE IF EXISTS `book_categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `book_categories` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `category_code` varchar(32) NOT NULL,
  `name` varchar(100) NOT NULL,
  `color` varchar(24) NOT NULL DEFAULT '#06b6d4',
  PRIMARY KEY (`id`),
  UNIQUE KEY `category_code` (`category_code`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `book_categories`
--

LOCK TABLES `book_categories` WRITE;
/*!40000 ALTER TABLE `book_categories` DISABLE KEYS */;
INSERT INTO `book_categories` (`id`, `category_code`, `name`, `color`) VALUES (1,'cat-cs','Computer Science','#06b6d4'),(2,'cat-prog','Programming','#0ea5e9'),(3,'cat-is','Information Science','#2dd4bf'),(4,'cat-math','Mathematics','#3b82f6'),(5,'cat-phys','Physics','#6366f1'),(6,'cat-chem','Chemistry','#10b981'),(7,'cat-elec','Electronics','#f59e0b'),(8,'cat-mech','Mechanical Engineering','#f97316'),(9,'cat-civil','Civil Engineering','#eab308'),(10,'cat-ref','Reference','#a855f7'),(11,'cat-mag','Magazines & Journals','#fb7185');
/*!40000 ALTER TABLE `book_categories` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `book_copies`
--

DROP TABLE IF EXISTS `book_copies`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `book_copies` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `book_id` int(11) NOT NULL,
  `copy_code` varchar(48) NOT NULL,
  `shelf_location_id` int(11) DEFAULT NULL,
  `status` enum('AVAILABLE','HELD_BY_STUDENT','BORROWED','RETURNED','OVERDUE','DAMAGED','LOST') NOT NULL DEFAULT 'AVAILABLE',
  `condition_notes` varchar(255) DEFAULT '',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `copy_code` (`copy_code`),
  KEY `fk_copy_loc` (`shelf_location_id`),
  KEY `idx_copy_book_status` (`book_id`,`status`),
  CONSTRAINT `fk_copy_book` FOREIGN KEY (`book_id`) REFERENCES `books` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_copy_loc` FOREIGN KEY (`shelf_location_id`) REFERENCES `book_locations` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=228 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `book_copies`
--

LOCK TABLES `book_copies` WRITE;
/*!40000 ALTER TABLE `book_copies` DISABLE KEYS */;
INSERT INTO `book_copies` (`id`, `book_id`, `copy_code`, `shelf_location_id`, `status`, `condition_notes`, `created_at`, `updated_at`) VALUES (1,1,'BK001-C01',1,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(2,1,'BK001-C02',1,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(3,1,'BK001-C03',1,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(4,1,'BK001-C04',1,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(5,1,'BK001-C05',1,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(6,1,'BK001-C06',1,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(7,2,'BK002-C01',2,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(8,2,'BK002-C02',2,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(9,2,'BK002-C03',2,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(10,2,'BK002-C04',2,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(11,2,'BK002-C05',2,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(12,2,'BK002-C06',2,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(13,2,'BK002-C07',2,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(14,2,'BK002-C08',2,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(15,3,'BK003-C01',3,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(16,3,'BK003-C02',3,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(17,3,'BK003-C03',3,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(18,3,'BK003-C04',3,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(19,3,'BK003-C05',3,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(20,4,'BK004-C01',4,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(21,4,'BK004-C02',4,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(22,4,'BK004-C03',4,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(23,4,'BK004-C04',4,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(24,4,'BK004-C05',4,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(25,4,'BK004-C06',4,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(26,4,'BK004-C07',4,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(27,5,'BK005-C01',5,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(28,5,'BK005-C02',5,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(29,5,'BK005-C03',5,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(30,5,'BK005-C04',5,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(31,5,'BK005-C05',5,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(32,5,'BK005-C06',5,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(33,6,'BK006-C01',6,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(34,6,'BK006-C02',6,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(35,6,'BK006-C03',6,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(36,6,'BK006-C04',6,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(37,7,'BK007-C01',7,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(38,7,'BK007-C02',7,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(39,7,'BK007-C03',7,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(40,7,'BK007-C04',7,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(41,7,'BK007-C05',7,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(42,7,'BK007-C06',7,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(43,8,'BK008-C01',8,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(44,8,'BK008-C02',8,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(45,8,'BK008-C03',8,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(46,8,'BK008-C04',8,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(47,8,'BK008-C05',8,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(48,9,'BK009-C01',9,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(49,9,'BK009-C02',9,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(50,9,'BK009-C03',9,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(51,9,'BK009-C04',9,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(52,9,'BK009-C05',9,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(53,9,'BK009-C06',9,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(54,10,'BK010-C01',10,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(55,10,'BK010-C02',10,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(56,10,'BK010-C03',10,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(57,10,'BK010-C04',10,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(58,10,'BK010-C05',10,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(59,11,'BK011-C01',11,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(60,11,'BK011-C02',11,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(61,11,'BK011-C03',11,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(62,11,'BK011-C04',11,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(63,12,'BK012-C01',12,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(64,12,'BK012-C02',12,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(65,12,'BK012-C03',12,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(66,12,'BK012-C04',12,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(67,13,'BK013-C01',13,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(68,13,'BK013-C02',13,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(69,13,'BK013-C03',13,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(70,13,'BK013-C04',13,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(71,14,'BK014-C01',14,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(72,14,'BK014-C02',14,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(73,14,'BK014-C03',14,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(74,14,'BK014-C04',14,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(75,14,'BK014-C05',14,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(76,15,'BK015-C01',15,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(77,15,'BK015-C02',15,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(78,15,'BK015-C03',15,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(79,15,'BK015-C04',15,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(80,15,'BK015-C05',15,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(81,15,'BK015-C06',15,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(82,15,'BK015-C07',15,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(83,16,'BK016-C01',16,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(84,16,'BK016-C02',16,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(85,16,'BK016-C03',16,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(86,16,'BK016-C04',16,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(87,16,'BK016-C05',16,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(88,16,'BK016-C06',16,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(89,16,'BK016-C07',16,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(90,16,'BK016-C08',16,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(91,17,'BK017-C01',17,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(92,17,'BK017-C02',17,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(93,17,'BK017-C03',17,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(94,17,'BK017-C04',17,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(95,17,'BK017-C05',17,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(96,17,'BK017-C06',17,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(97,17,'BK017-C07',17,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(98,17,'BK017-C08',17,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(99,17,'BK017-C09',17,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(100,18,'BK018-C01',18,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(101,18,'BK018-C02',18,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(102,18,'BK018-C03',18,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(103,18,'BK018-C04',18,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(104,18,'BK018-C05',18,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(105,19,'BK019-C01',19,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(106,19,'BK019-C02',19,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(107,19,'BK019-C03',19,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(108,19,'BK019-C04',19,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(109,19,'BK019-C05',19,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(110,19,'BK019-C06',19,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(111,19,'BK019-C07',19,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(112,19,'BK019-C08',19,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(113,19,'BK019-C09',19,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(114,19,'BK019-C10',19,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(115,20,'BK020-C01',20,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(116,20,'BK020-C02',20,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(117,20,'BK020-C03',20,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(118,20,'BK020-C04',20,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(119,20,'BK020-C05',20,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(120,21,'BK021-C01',21,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(121,21,'BK021-C02',21,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(122,21,'BK021-C03',21,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(123,21,'BK021-C04',21,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(124,21,'BK021-C05',21,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(125,21,'BK021-C06',21,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(126,22,'BK022-C01',22,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(127,22,'BK022-C02',22,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(128,22,'BK022-C03',22,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(129,22,'BK022-C04',22,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(130,23,'BK023-C01',23,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(131,23,'BK023-C02',23,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(132,23,'BK023-C03',23,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(133,23,'BK023-C04',23,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(134,23,'BK023-C05',23,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(135,23,'BK023-C06',23,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(136,23,'BK023-C07',23,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(137,24,'BK024-C01',24,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(138,24,'BK024-C02',24,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(139,24,'BK024-C03',24,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(140,24,'BK024-C04',24,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(141,24,'BK024-C05',24,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(142,24,'BK024-C06',24,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(143,25,'BK025-C01',25,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(144,25,'BK025-C02',25,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(145,25,'BK025-C03',25,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(146,25,'BK025-C04',25,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(147,25,'BK025-C05',25,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(148,26,'BK026-C01',26,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(149,26,'BK026-C02',26,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(150,26,'BK026-C03',26,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(151,26,'BK026-C04',26,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(152,26,'BK026-C05',26,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(153,26,'BK026-C06',26,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(154,26,'BK026-C07',26,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(155,26,'BK026-C08',26,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(156,27,'BK027-C01',27,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(157,27,'BK027-C02',27,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(158,27,'BK027-C03',27,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(159,27,'BK027-C04',27,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(160,27,'BK027-C05',27,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(161,27,'BK027-C06',27,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(162,28,'BK028-C01',28,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(163,28,'BK028-C02',28,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(164,28,'BK028-C03',28,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(165,28,'BK028-C04',28,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(166,29,'BK029-C01',29,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(167,29,'BK029-C02',29,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(168,29,'BK029-C03',29,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(169,29,'BK029-C04',29,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(170,29,'BK029-C05',29,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(171,29,'BK029-C06',29,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(172,30,'BK030-C01',30,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(173,30,'BK030-C02',30,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(174,30,'BK030-C03',30,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(175,30,'BK030-C04',30,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(176,30,'BK030-C05',30,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(177,30,'BK030-C06',30,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(178,30,'BK030-C07',30,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(179,31,'BK031-C01',31,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(180,31,'BK031-C02',31,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(181,31,'BK031-C03',31,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(182,31,'BK031-C04',31,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(183,31,'BK031-C05',31,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(184,31,'BK031-C06',31,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(185,31,'BK031-C07',31,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(186,31,'BK031-C08',31,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(187,32,'BK032-C01',32,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(188,32,'BK032-C02',32,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(189,32,'BK032-C03',32,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(190,32,'BK032-C04',32,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(191,32,'BK032-C05',32,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(192,33,'BK033-C01',33,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(193,33,'BK033-C02',33,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(194,33,'BK033-C03',33,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(195,33,'BK033-C04',33,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(196,33,'BK033-C05',33,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(197,33,'BK033-C06',33,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(198,34,'BK034-C01',34,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(199,34,'BK034-C02',34,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(200,34,'BK034-C03',34,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(201,34,'BK034-C04',34,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(202,34,'BK034-C05',34,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(203,35,'BK035-C01',35,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(204,35,'BK035-C02',35,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(205,35,'BK035-C03',35,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(206,35,'BK035-C04',35,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(207,35,'BK035-C05',35,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(208,36,'BK036-C01',36,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(209,36,'BK036-C02',36,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(210,36,'BK036-C03',36,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(211,37,'BK037-C01',37,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(212,37,'BK037-C02',37,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(213,37,'BK037-C03',37,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(214,38,'BK038-C01',38,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(215,38,'BK038-C02',38,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(216,38,'BK038-C03',38,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(217,38,'BK038-C04',38,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(218,39,'BK039-C01',39,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(219,39,'BK039-C02',39,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(220,39,'BK039-C03',39,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(221,39,'BK039-C04',39,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(222,40,'BK040-C01',40,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(223,40,'BK040-C02',40,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(224,40,'BK040-C03',40,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(225,40,'BK040-C04',40,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(226,40,'BK040-C05',40,'AVAILABLE','','2026-12-17 19:39:25','2026-12-17 19:39:25'),(227,40,'BK040-C06',40,'BORROWED','','2026-12-17 19:39:25','2026-12-17 19:39:25');
/*!40000 ALTER TABLE `book_copies` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `book_locations`
--

DROP TABLE IF EXISTS `book_locations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `book_locations` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `book_id` int(11) NOT NULL,
  `bookshelf_id` int(11) NOT NULL,
  `rack_number` varchar(16) NOT NULL,
  `shelf_level` int(11) NOT NULL DEFAULT 1,
  `position_number` int(11) NOT NULL DEFAULT 1,
  `world_x` decimal(8,2) NOT NULL,
  `world_y` decimal(8,2) NOT NULL,
  `world_z` decimal(8,2) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `book_id` (`book_id`),
  KEY `idx_loc_shelf` (`bookshelf_id`),
  CONSTRAINT `fk_loc_book` FOREIGN KEY (`book_id`) REFERENCES `books` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_loc_shelf` FOREIGN KEY (`bookshelf_id`) REFERENCES `bookshelves` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=41 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `book_locations`
--

LOCK TABLES `book_locations` WRITE;
/*!40000 ALTER TABLE `book_locations` DISABLE KEYS */;
INSERT INTO `book_locations` (`id`, `book_id`, `bookshelf_id`, `rack_number`, `shelf_level`, `position_number`, `world_x`, `world_y`, `world_z`) VALUES (1,1,2,'R03',2,8,-9.64,0.93,4.76),(2,2,1,'R01',3,2,-17.75,1.41,4.76),(3,3,2,'R01',2,3,-11.96,0.93,4.76),(4,4,1,'R02',2,5,-16.54,0.93,4.76),(5,5,5,'R01',3,4,-11.88,1.41,-1.24),(6,6,5,'R02',2,7,-10.68,0.93,-1.24),(7,7,11,'R02',3,6,-16.46,7.01,-1.24),(8,8,2,'R01',4,6,-11.72,1.89,4.76),(9,9,4,'R01',2,2,-17.75,0.93,-1.24),(10,10,11,'R01',3,3,-17.66,7.01,-1.24),(11,11,11,'R02',2,5,-16.54,6.53,-1.24),(12,12,4,'R02',3,6,-16.46,1.41,-1.24),(13,13,1,'R03',2,7,-15.42,0.93,4.76),(14,14,2,'R02',1,9,-10.51,0.45,4.76),(15,15,3,'R01',2,4,-6.28,0.93,4.76),(16,16,3,'R02',3,5,-5.24,1.41,4.76),(17,17,10,'R01',2,2,-6.45,6.53,4.76),(18,18,3,'R03',2,6,-4.20,0.93,4.76),(19,19,8,'R01',2,3,-17.66,6.53,4.76),(20,20,8,'R02',3,5,-16.54,7.01,4.76),(21,21,8,'R03',2,4,-15.66,6.53,4.76),(22,22,10,'R02',3,7,-5.08,7.01,4.76),(23,23,9,'R01',2,2,-12.05,6.53,4.76),(24,24,9,'R02',3,5,-10.84,7.01,4.76),(25,25,9,'R03',2,8,-9.64,6.53,4.76),(26,26,12,'R01',2,3,9.64,6.53,4.76),(27,27,12,'R02',3,6,10.84,7.01,4.76),(28,28,15,'R01',2,4,9.72,6.53,-1.24),(29,29,15,'R02',3,5,10.76,7.01,-1.24),(30,30,13,'R01',2,2,15.25,6.53,4.76),(31,31,13,'R02',3,4,16.38,7.01,4.76),(32,32,13,'R03',2,7,17.58,6.53,4.76),(33,33,14,'R01',2,3,-11.96,6.53,-1.24),(34,34,14,'R02',3,6,-10.76,7.01,-1.24),(35,35,14,'R03',2,8,-9.64,6.53,-1.24),(36,36,6,'R01',2,2,-6.45,0.93,-1.24),(37,37,16,'R02',2,5,16.46,6.53,-1.24),(38,38,7,'R01',2,4,9.72,0.93,-1.24),(39,39,7,'R02',3,6,10.84,1.41,-1.24),(40,40,11,'R03',2,9,-15.25,6.53,-1.24);
/*!40000 ALTER TABLE `book_locations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `book_return_records`
--

DROP TABLE IF EXISTS `book_return_records`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `book_return_records` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `borrow_record_id` int(11) NOT NULL,
  `student_id` int(11) NOT NULL,
  `book_copy_id` int(11) DEFAULT NULL,
  `return_date` date NOT NULL,
  `condition_status` enum('GOOD','DAMAGED','LOST') NOT NULL DEFAULT 'GOOD',
  `late_days` int(11) NOT NULL DEFAULT 0,
  `late_fine` decimal(10,2) NOT NULL DEFAULT 0.00,
  `damage_fee` decimal(10,2) NOT NULL DEFAULT 0.00,
  `payment_id` int(11) DEFAULT NULL,
  `return_status` enum('COMPLETED','PENDING_INSPECTION') NOT NULL DEFAULT 'COMPLETED',
  `reshelved` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `borrow_record_id` (`borrow_record_id`),
  KEY `fk_ret_student` (`student_id`),
  KEY `fk_ret_copy` (`book_copy_id`),
  KEY `fk_ret_payment` (`payment_id`),
  CONSTRAINT `fk_ret_borrow` FOREIGN KEY (`borrow_record_id`) REFERENCES `borrow_records` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ret_copy` FOREIGN KEY (`book_copy_id`) REFERENCES `book_copies` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_ret_payment` FOREIGN KEY (`payment_id`) REFERENCES `payments` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_ret_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `book_return_records`
--

LOCK TABLES `book_return_records` WRITE;
/*!40000 ALTER TABLE `book_return_records` DISABLE KEYS */;
/*!40000 ALTER TABLE `book_return_records` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `books`
--

DROP TABLE IF EXISTS `books`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `books` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `book_code` varchar(32) NOT NULL,
  `title` varchar(255) NOT NULL,
  `author` varchar(200) NOT NULL,
  `isbn` varchar(32) NOT NULL,
  `publisher` varchar(160) DEFAULT '',
  `pub_year` int(11) NOT NULL DEFAULT 2024,
  `category_id` int(11) NOT NULL,
  `department` varchar(120) NOT NULL,
  `description` text DEFAULT NULL,
  `cover_url` longtext DEFAULT NULL,
  `cover_color` varchar(24) DEFAULT '#0284c7',
  `total_copies` int(11) NOT NULL DEFAULT 1,
  `available_copies` int(11) NOT NULL DEFAULT 1,
  `search_count` int(11) NOT NULL DEFAULT 0,
  `borrow_count` int(11) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `rental_fee` decimal(10,2) NOT NULL DEFAULT 20.00,
  `borrow_days` int(11) NOT NULL DEFAULT 7,
  `late_fee_per_day` decimal(10,2) NOT NULL DEFAULT 5.00,
  PRIMARY KEY (`id`),
  UNIQUE KEY `book_code` (`book_code`),
  KEY `fk_book_category` (`category_id`),
  KEY `idx_books_title` (`title`),
  KEY `idx_books_isbn` (`isbn`),
  KEY `idx_books_dept` (`department`),
  CONSTRAINT `fk_book_category` FOREIGN KEY (`category_id`) REFERENCES `book_categories` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=41 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `books`
--

LOCK TABLES `books` WRITE;
/*!40000 ALTER TABLE `books` DISABLE KEYS */;
INSERT INTO `books` (`id`, `book_code`, `title`, `author`, `isbn`, `publisher`, `pub_year`, `category_id`, `department`, `description`, `cover_url`, `cover_color`, `total_copies`, `available_copies`, `search_count`, `borrow_count`, `created_at`, `rental_fee`, `borrow_days`, `late_fee_per_day`) VALUES (1,'BK001','Introduction to Java Programming','Y. Daniel Liang','9780134670942','Pearson Education',2022,2,'Computer Science','Comprehensive guide to object-oriented programming, data structures, and GUI design in Java.','','#0284c7',6,4,148,89,'2026-12-17 19:39:25',20.00,7,5.00),(2,'BK002','Introduction to Algorithms','Thomas H. Cormen, Charles E. Leiserson','9780262046305','MIT Press',2022,1,'Computer Science','Authoritative textbook covering graph algorithms, dynamic programming, and amortized analysis.','','#1d4ed8',8,5,215,142,'2026-12-17 19:39:25',20.00,7,5.00),(3,'BK003','Clean Code: Agile Software Craftsmanship','Robert C. Martin','9780132350884','Prentice Hall',2020,2,'Computer Science','Practical principles and patterns for writing readable, maintainable, and testable code.','','#0f766e',5,2,132,95,'2026-12-17 19:39:25',20.00,7,5.00),(4,'BK004','Operating System Concepts','Abraham Silberschatz, Greg Gagne','9781119800361','Wiley',2021,1,'Computer Science','Foundational coverage of process scheduling, virtual memory, concurrency, and distributed OS.','','#4338ca',7,5,98,64,'2026-12-17 19:39:25',20.00,7,5.00),(5,'BK005','Computer Networking: A Top-Down Approach','James F. Kurose, Keith W. Ross','9780136681557','Pearson',2021,1,'Computer Science','Modern internet architecture from application protocols down to physical-layer networking.','','#0369a1',6,4,86,52,'2026-12-17 19:39:25',20.00,7,5.00),(6,'BK006','Designing Data-Intensive Applications','Martin Kleppmann','9781449373320','O\'Reilly Media',2021,1,'Computer Science','Deep dive into distributed systems, replication, consensus, and stream processing.','','#be123c',4,1,164,112,'2026-12-17 19:39:25',20.00,7,5.00),(7,'BK007','Python Programming','Eric Matthes','9781718502703','No Starch Press',2024,2,'Information Science','Hands-on introduction to Python fundamentals, automation, APIs, and data structures.','','#0891b2',6,6,175,81,'2026-12-17 19:39:25',20.00,7,5.00),(8,'BK008','The Pragmatic Programmer','David Thomas, Andrew Hunt','9780135957059','Addison-Wesley',2020,2,'Computer Science','Timeless software engineering practices for adaptability, automation, and clean architecture.','','#b45309',5,3,91,58,'2026-12-17 19:39:25',20.00,7,5.00),(9,'BK009','Database System Concepts','Abraham Silberschatz, Henry F. Korth','9780078022159','McGraw-Hill',2020,3,'Information Science','Relational algebra, SQL query optimization, transactions, and NoSQL storage engines.','','#0e7490',6,4,105,68,'2026-12-17 19:39:25',10.00,14,5.00),(10,'BK010','Artificial Intelligence: A Modern Approach','Stuart Russell, Peter Norvig','9780134610993','Pearson',2021,3,'Information Science','Standard reference on search, probabilistic reasoning, reinforcement learning, and NLP.','','#2563eb',5,3,178,104,'2026-12-17 19:39:25',10.00,14,5.00),(11,'BK011','Pattern Recognition and Machine Learning','Christopher M. Bishop','9780387310732','Springer',2019,3,'Information Science','Bayesian statistical methods, graphical models, kernel methods, and neural networks.','','#7c3aed',4,3,88,44,'2026-12-17 19:39:25',10.00,14,5.00),(12,'BK012','Information Retrieval & Web Search','Christopher D. Manning, Prabhakar Raghavan','9780521865715','Cambridge University Press',2020,3,'Information Science','Inverted indexes, vector space ranking, link analysis, and text classification.','','#0d9488',4,4,54,31,'2026-12-17 19:39:25',10.00,14,5.00),(13,'BK013','Compilers: Principles, Techniques, and Tools','Alfred V. Aho, Monica S. Lam','9780321486813','Addison-Wesley',2019,1,'Computer Science','The classic Dragon Book covering lexical analysis, parsing, type checking, and code generation.','','#9333ea',4,2,73,49,'2026-12-17 19:39:25',20.00,7,5.00),(14,'BK014','Effective TypeScript','Dan Vanderkam','9781098155063','O\'Reilly Media',2024,2,'Information Science','83 specific ways to improve type safety, generics, and inference in modern TypeScript.','','#0284c7',5,4,95,41,'2026-12-17 19:39:25',20.00,7,5.00),(15,'BK015','Linear Algebra and Its Applications','Gilbert Strang','9780030105678','Cengage Learning',2021,4,'Mathematics','Eigenvalues, orthogonality, singular value decomposition, and engineering matrix methods.','','#1e40af',7,5,120,82,'2026-12-17 19:39:25',10.00,14,5.00),(16,'BK016','Discrete Mathematics and Its Applications','Kenneth H. Rosen','9781259676512','McGraw-Hill',2020,4,'Mathematics','Logic, proof techniques, combinatorics, graph theory, and formal computation models.','','#3730a3',8,6,102,77,'2026-12-17 19:39:25',10.00,14,5.00),(17,'BK017','Advanced Engineering Mathematics','Erwin Kreyszig','9780470458365','Wiley',2021,4,'Mathematics','Differential equations, Fourier analysis, complex variables, and numerical PDEs.','','#0f172a',9,7,94,66,'2026-12-17 19:39:25',10.00,14,5.00),(18,'BK018','Probability and Statistics for Engineers','Ronald E. Walpole, Raymond H. Myers','9780134115856','Pearson',2021,4,'Mathematics','Stochastic processes, hypothesis testing, regression analysis, and reliability theory.','','#1d4ed8',5,4,67,39,'2026-12-17 19:39:25',10.00,14,5.00),(19,'BK019','Fundamentals of Physics','David Halliday, Robert Resnick, Jearl Walker','9781119460138','Wiley',2022,5,'Physics','Mechanics, thermodynamics, electromagnetism, and optics with rigorous problem sets.','','#4f46e5',10,7,118,84,'2026-12-17 19:39:25',10.00,14,5.00),(20,'BK020','Introduction to Quantum Mechanics','David J. Griffiths, Darrell F. Schroeter','9781107189638','Cambridge University Press',2021,5,'Physics','Wave functions, operator formalism, angular momentum, and perturbation theory.','','#6d28d9',5,3,85,51,'2026-12-17 19:39:25',10.00,14,5.00),(21,'BK021','Introduction to Electrodynamics','David J. Griffiths','9781108420419','Cambridge University Press',2020,5,'Physics','Vector calculus, electrostatics, magnetostatics, Maxwell\'s equations, and relativistic fields.','','#4338ca',6,5,62,38,'2026-12-17 19:39:25',10.00,14,5.00),(22,'BK022','Optics and Photonics Principles','Eugene Hecht','9780133977226','Pearson',2020,5,'Physics','Geometric optics, diffraction, interferometry, lasers, and fiber-optic propagation.','','#312e81',4,4,47,22,'2026-12-17 19:39:25',10.00,14,5.00),(23,'BK023','Organic Chemistry','Paula Yurkanis Bruice','9780134042282','Pearson',2021,6,'Chemistry','Reaction mechanisms, stereochemistry, spectroscopy, and bio-organic synthesis.','','#059669',7,5,79,55,'2026-12-17 19:39:25',10.00,14,5.00),(24,'BK024','Atkins\' Physical Chemistry','Peter Atkins, Julio de Paula','9780198769866','Oxford University Press',2022,6,'Chemistry','Thermodynamics, chemical kinetics, quantum chemistry, and molecular spectroscopy.','','#047857',6,4,71,47,'2026-12-17 19:39:25',10.00,14,5.00),(25,'BK025','Inorganic Chemistry','Gary L. Miessler, Paul J. Fischer','9780321811059','Pearson',2020,6,'Chemistry','Symmetry, molecular orbital theory, coordination complexes, and organometallic catalysis.','','#10b981',5,5,43,25,'2026-12-17 19:39:25',10.00,14,5.00),(26,'BK026','Microelectronic Circuits','Adel S. Sedra, Kenneth C. Smith','9780190853464','Oxford University Press',2021,7,'Electronics','MOSFET amplifiers, operational amplifiers, CMOS logic, and analog integrated circuits.','','#d97706',8,6,112,74,'2026-12-17 19:39:25',10.00,14,5.00),(27,'BK027','Digital Design and Computer Architecture','Sarah Harris, David Harris','9780128200643','Morgan Kaufmann',2022,7,'Electronics','Combinational & sequential logic, Verilog/SystemVerilog, and RISC-V processor design.','','#b45309',6,4,96,61,'2026-12-17 19:39:25',10.00,14,5.00),(28,'BK028','CMOS VLSI Design: A Circuits Perspective','Neil H. E. Weste, David Harris','9780321547743','Addison-Wesley',2020,7,'Electronics','Nanometer CMOS fabrication, static timing analysis, low-power design, and verification.','','#db2777',4,3,68,37,'2026-12-17 19:39:25',10.00,14,5.00),(29,'BK029','Signals and Systems','Alan V. Oppenheim, Alan S. Willsky','9780138147570','Prentice Hall',2020,7,'Electronics','Continuous and discrete-time Fourier, Laplace, and Z-transforms for signal processing.','','#be185d',6,5,84,53,'2026-12-17 19:39:25',10.00,14,5.00),(30,'BK030','Shigley\'s Mechanical Engineering Design','Richard G. Budynas, J. Keith Nisbett','9780073398204','McGraw-Hill',2021,8,'Mechanical Engineering','Failure theories, fatigue analysis, shaft and gear design, and finite element fundamentals.','','#ea580c',7,5,92,67,'2026-12-17 19:39:25',10.00,14,5.00),(31,'BK031','Thermodynamics: An Engineering Approach','Yunus A. Cengel, Michael A. Boles','9781259822674','McGraw-Hill',2022,8,'Mechanical Engineering','Energy conversion cycles, entropy, exergy, and compressible gas dynamics.','','#c2410c',8,6,88,59,'2026-12-17 19:39:25',10.00,14,5.00),(32,'BK032','Fluid Mechanics','Frank M. White','9781260258318','McGraw-Hill',2021,8,'Mechanical Engineering','Navier-Stokes equations, boundary layers, pipe flow, and turbomachinery.','','#9a3412',5,4,65,41,'2026-12-17 19:39:25',10.00,14,5.00),(33,'BK033','Structural Analysis','Russell C. Hibbeler','9780134610672','Pearson',2021,9,'Civil Engineering','Determinate and indeterminate trusses, beams, frames, and matrix stiffness methods.','','#ca8a04',6,4,77,48,'2026-12-17 19:39:25',10.00,14,5.00),(34,'BK034','Principles of Geotechnical Engineering','Braja M. Das, Khaled Sobhan','9781305970939','Cengage Learning',2021,9,'Civil Engineering','Soil mechanics, consolidation, shear strength, slope stability, and foundation engineering.','','#a16207',5,4,58,33,'2026-12-17 19:39:25',10.00,14,5.00),(35,'BK035','Design of Reinforced Concrete','Jack C. McCormac, Russell H. Brown','9781118879108','Wiley',2020,9,'Civil Engineering','ACI code design of beams, columns, slabs, footings, and retaining walls.','','#854d0e',5,5,49,27,'2026-12-17 19:39:25',10.00,14,5.00),(36,'BK036','IEEE Standard Dictionary of Electrical & CS Terms','IEEE Standards Board','9780738153490','IEEE Press',2023,10,'Computer Science','Authoritative reference glossary for computing, signal processing, and hardware standards.','','#7e22ce',3,3,41,12,'2026-12-17 19:39:25',30.00,7,5.00),(37,'BK037','Marks\' Standard Handbook for Mechanical Engineers','Ali Sadegh, William Worek','9781259588501','McGraw-Hill',2021,10,'Mechanical Engineering','Comprehensive engineering tables, materials data, and thermal-fluid design formulas.','','#9333ea',3,3,53,14,'2026-12-17 19:39:25',50.00,7,5.00),(38,'BK038','IEEE Spectrum Annual Compendium 2026','IEEE Editorial Board','9781665490012','IEEE',2026,11,'Information Science','Curated annual volume covering AI hardware, quantum computing, and sustainable energy.','','#e11d48',4,4,64,19,'2026-12-17 19:39:25',10.00,14,5.00),(39,'BK039','Communications of the ACM — Systems Issue','ACM Editorial','9781450399999','ACM Press',2026,11,'Computer Science','Peer-reviewed survey articles on cloud-native architecture and formal verification.','','#f43f5e',4,3,59,21,'2026-12-17 19:39:25',10.00,14,5.00),(40,'BK040','Deep Learning Foundations & Concepts','Christopher M. Bishop, Hugh Bishop','9783031454677','Springer',2024,3,'Information Science','Modern neural architectures, transformers, diffusion models, and optimization theory.','','#06b6d4',6,5,156,64,'2026-12-17 19:39:25',50.00,7,5.00);
/*!40000 ALTER TABLE `books` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `bookshelves`
--

DROP TABLE IF EXISTS `bookshelves`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `bookshelves` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `shelf_code` varchar(32) NOT NULL,
  `floor_id` int(11) NOT NULL,
  `zone_id` int(11) NOT NULL,
  `label` varchar(160) NOT NULL,
  `category` varchar(100) NOT NULL,
  `department` varchar(120) NOT NULL,
  `position_x` decimal(8,2) NOT NULL,
  `position_y` decimal(8,2) NOT NULL,
  `position_z` decimal(8,2) NOT NULL,
  `rotation_y` decimal(8,4) NOT NULL DEFAULT 0.0000,
  `levels` int(11) NOT NULL DEFAULT 4,
  `racks_per_level` int(11) NOT NULL DEFAULT 3,
  `width` decimal(6,2) NOT NULL DEFAULT 3.20,
  `height` decimal(6,2) NOT NULL DEFAULT 2.30,
  `depth` decimal(6,2) NOT NULL DEFAULT 0.72,
  `accent_color` varchar(24) NOT NULL DEFAULT '#06b6d4',
  PRIMARY KEY (`id`),
  UNIQUE KEY `shelf_code` (`shelf_code`),
  KEY `fk_shelf_zone` (`zone_id`),
  KEY `idx_shelf_floor` (`floor_id`),
  CONSTRAINT `fk_shelf_floor` FOREIGN KEY (`floor_id`) REFERENCES `floors` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_shelf_zone` FOREIGN KEY (`zone_id`) REFERENCES `library_zones` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=17 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `bookshelves`
--

LOCK TABLES `bookshelves` WRITE;
/*!40000 ALTER TABLE `bookshelves` DISABLE KEYS */;
INSERT INTO `bookshelves` (`id`, `shelf_code`, `floor_id`, `zone_id`, `label`, `category`, `department`, `position_x`, `position_y`, `position_z`, `rotation_y`, `levels`, `racks_per_level`, `width`, `height`, `depth`, `accent_color`) VALUES (1,'F1-A01',1,2,'F1-A01 — Computer Science','Computer Science','Computer Science',-16.50,0.00,4.60,0.0000,4,3,3.20,2.30,0.72,'#06b6d4'),(2,'F1-A02',1,2,'F1-A02 — Programming','Programming','Computer Science',-10.80,0.00,4.60,0.0000,4,3,3.20,2.30,0.72,'#0ea5e9'),(3,'F1-A03',1,2,'F1-A03 — Mathematics','Mathematics','Mathematics',-5.20,0.00,4.60,0.0000,4,3,3.20,2.30,0.72,'#3b82f6'),(4,'F1-A04',1,2,'F1-A04 — Information Science','Information Science','Information Science',-16.50,0.00,-1.40,0.0000,4,3,3.20,2.30,0.72,'#22d3ee'),(5,'F1-A05',1,2,'F1-A05 — Systems & Networks','Computer Science','Computer Science',-10.80,0.00,-1.40,0.0000,4,3,3.20,2.30,0.72,'#38bdf8'),(6,'F1-R01',1,2,'F1-R01 — Reference Archive','Reference','Computer Science',-5.20,0.00,-1.40,0.0000,4,3,3.20,2.30,0.72,'#a855f7'),(7,'F1-M01',1,5,'F1-M01 — Periodicals & Journals','Magazines & Journals','Information Science',10.80,0.00,-1.40,0.0000,4,3,3.20,2.30,0.72,'#fb7185'),(8,'F2-B01',2,8,'F2-B01 — Physics','Physics','Physics',-16.50,5.60,4.60,0.0000,4,3,3.20,2.30,0.72,'#6366f1'),(9,'F2-B02',2,8,'F2-B02 — Chemistry','Chemistry','Chemistry',-10.80,5.60,4.60,0.0000,4,3,3.20,2.30,0.72,'#10b981'),(10,'F2-B03',2,8,'F2-B03 — Applied Math & Optics','Mathematics','Mathematics',-5.20,5.60,4.60,0.0000,4,3,3.20,2.30,0.72,'#60a5fa'),(11,'F2-B04',2,8,'F2-B04 — Python & AI Programming','Programming','Information Science',-16.50,5.60,-1.40,0.0000,4,3,3.20,2.30,0.72,'#06b6d4'),(12,'F2-C01',2,8,'F2-C01 — Electronics','Electronics','Electronics',10.80,5.60,4.60,0.0000,4,3,3.20,2.30,0.72,'#f59e0b'),(13,'F2-C02',2,8,'F2-C02 — Mechanical Engg.','Mechanical Engineering','Mechanical Engineering',16.50,5.60,4.60,0.0000,4,3,3.20,2.30,0.72,'#f97316'),(14,'F2-C03',2,8,'F2-C03 — Civil Engineering','Civil Engineering','Civil Engineering',-10.80,5.60,-1.40,0.0000,4,3,3.20,2.30,0.72,'#eab308'),(15,'F2-C04',2,8,'F2-C04 — VLSI & Embedded','Electronics','Electronics',10.80,5.60,-1.40,0.0000,4,3,3.20,2.30,0.72,'#ec4899'),(16,'F2-R02',2,8,'F2-R02 — Engineering Reference','Reference','Mechanical Engineering',16.50,5.60,-1.40,0.0000,4,3,3.20,2.30,0.72,'#c084fc');
/*!40000 ALTER TABLE `bookshelves` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `borrow_records`
--

DROP TABLE IF EXISTS `borrow_records`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `borrow_records` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `record_code` varchar(32) NOT NULL,
  `book_id` int(11) NOT NULL,
  `student_id` int(11) NOT NULL,
  `issue_date` date NOT NULL,
  `due_date` date NOT NULL,
  `return_date` date DEFAULT NULL,
  `renew_count` int(11) NOT NULL DEFAULT 0,
  `status` enum('active','returned','overdue','damaged','lost') NOT NULL DEFAULT 'active',
  `fine_amount` decimal(10,2) NOT NULL DEFAULT 0.00,
  `visit_id` int(11) DEFAULT NULL,
  `book_copy_id` int(11) DEFAULT NULL,
  `borrowed_at` timestamp NULL DEFAULT current_timestamp(),
  `returned_at` timestamp NULL DEFAULT NULL,
  `rental_fee` decimal(10,2) NOT NULL DEFAULT 0.00,
  `late_fine` decimal(10,2) NOT NULL DEFAULT 0.00,
  `damage_fee` decimal(10,2) NOT NULL DEFAULT 0.00,
  `total_paid` decimal(10,2) NOT NULL DEFAULT 0.00,
  `receipt_number` varchar(64) DEFAULT NULL,
  `payment_status` varchar(24) NOT NULL DEFAULT 'PAID',
  `payment_method` varchar(24) NOT NULL DEFAULT 'CASH',
  `condition_status` varchar(24) NOT NULL DEFAULT 'GOOD',
  PRIMARY KEY (`id`),
  UNIQUE KEY `record_code` (`record_code`),
  KEY `fk_borrow_book` (`book_id`),
  KEY `idx_borrow_student_status` (`student_id`,`status`),
  CONSTRAINT `fk_borrow_book` FOREIGN KEY (`book_id`) REFERENCES `books` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_borrow_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `borrow_records`
--

LOCK TABLES `borrow_records` WRITE;
/*!40000 ALTER TABLE `borrow_records` DISABLE KEYS */;
INSERT INTO `borrow_records` (`id`, `record_code`, `book_id`, `student_id`, `issue_date`, `due_date`, `return_date`, `renew_count`, `status`, `fine_amount`, `visit_id`, `book_copy_id`, `borrowed_at`, `returned_at`, `rental_fee`, `late_fine`, `damage_fee`, `total_paid`, `receipt_number`, `payment_status`, `payment_method`, `condition_status`) VALUES (1,'BRW-1001',1,1,'2026-12-05','2026-12-22',NULL,0,'active',0.00,NULL,1,'2026-12-17 19:39:25',NULL,20.00,0.00,0.00,20.00,'RCP-2026-1001','PAID','ONLINE_DEMO','GOOD'),(2,'BRW-1002',6,1,'2026-11-24','2026-12-10',NULL,1,'overdue',35.00,NULL,33,'2026-12-17 19:39:25',NULL,20.00,35.00,0.00,20.00,'RCP-2026-1002','PAID','CASH','GOOD'),(3,'BRW-1003',3,2,'2026-12-08','2026-12-24',NULL,0,'active',0.00,NULL,15,'2026-12-17 19:39:25',NULL,20.00,0.00,0.00,20.00,'RCP-2026-1003','PAID','ONLINE_DEMO','GOOD'),(4,'BRW-1004',15,1,'2026-11-01','2026-11-15','2026-11-14',0,'returned',0.00,NULL,76,'2026-12-17 19:39:25',NULL,10.00,0.00,0.00,10.00,'RCP-2026-1004','PAID','CASH','GOOD'),(5,'BRW-1005',30,3,'2026-12-01','2026-12-15',NULL,0,'overdue',10.00,NULL,172,'2026-12-17 19:39:25',NULL,10.00,10.00,0.00,10.00,'RCP-2026-1005','PAID','CASH','GOOD');
/*!40000 ALTER TABLE `borrow_records` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `elevator_state`
--

DROP TABLE IF EXISTS `elevator_state`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `elevator_state` (
  `id` int(11) NOT NULL,
  `current_floor` int(11) NOT NULL DEFAULT 1,
  `target_floor` int(11) NOT NULL DEFAULT 1,
  `door_state` enum('open','opening','closing','closed') NOT NULL DEFAULT 'open',
  `is_moving` tinyint(1) NOT NULL DEFAULT 0,
  `active_student_id` int(11) DEFAULT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `status` varchar(24) NOT NULL DEFAULT 'IDLE',
  `door_open_progress` decimal(4,3) NOT NULL DEFAULT 1.000,
  `cabin_y` decimal(6,3) NOT NULL DEFAULT 0.000,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `elevator_state`
--

LOCK TABLES `elevator_state` WRITE;
/*!40000 ALTER TABLE `elevator_state` DISABLE KEYS */;
INSERT INTO `elevator_state` (`id`, `current_floor`, `target_floor`, `door_state`, `is_moving`, `active_student_id`, `updated_at`, `status`, `door_open_progress`, `cabin_y`) VALUES (1,1,1,'open',0,NULL,'2026-12-17 19:39:25','IDLE',1.000,0.000);
/*!40000 ALTER TABLE `elevator_state` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `email_notifications`
--

DROP TABLE IF EXISTS `email_notifications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `email_notifications` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `student_id` int(11) NOT NULL,
  `receipt_number` varchar(64) NOT NULL,
  `recipient_email` varchar(190) NOT NULL,
  `subject` varchar(255) NOT NULL,
  `status` enum('PENDING','SENT','FAILED','NOT_CONFIGURED') NOT NULL DEFAULT 'PENDING',
  `error_message` text DEFAULT NULL,
  `idempotency_key` varchar(120) NOT NULL,
  `payload_json` longtext NOT NULL,
  `retry_count` int(11) NOT NULL DEFAULT 0,
  `sent_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `idempotency_key` (`idempotency_key`),
  KEY `idx_email_receipt` (`receipt_number`),
  KEY `idx_email_student_status` (`student_id`,`status`),
  CONSTRAINT `fk_email_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `email_notifications`
--

LOCK TABLES `email_notifications` WRITE;
/*!40000 ALTER TABLE `email_notifications` DISABLE KEYS */;
/*!40000 ALTER TABLE `email_notifications` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `fines`
--

DROP TABLE IF EXISTS `fines`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `fines` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `fine_code` varchar(32) NOT NULL,
  `student_id` int(11) NOT NULL,
  `borrow_record_id` int(11) NOT NULL,
  `amount` decimal(10,2) NOT NULL,
  `reason` varchar(255) NOT NULL,
  `status` enum('unpaid','paid') NOT NULL DEFAULT 'unpaid',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `fine_code` (`fine_code`),
  KEY `fk_fine_student` (`student_id`),
  KEY `fk_fine_borrow` (`borrow_record_id`),
  CONSTRAINT `fk_fine_borrow` FOREIGN KEY (`borrow_record_id`) REFERENCES `borrow_records` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_fine_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `fines`
--

LOCK TABLES `fines` WRITE;
/*!40000 ALTER TABLE `fines` DISABLE KEYS */;
INSERT INTO `fines` (`id`, `fine_code`, `student_id`, `borrow_record_id`, `amount`, `reason`, `status`, `created_at`) VALUES (1,'FINE-301',1,2,35.00,'7 days overdue @ ₹5/day','unpaid','2026-12-17 19:39:25'),(2,'FINE-302',3,5,10.00,'2 days overdue @ ₹5/day','unpaid','2026-12-17 19:39:25');
/*!40000 ALTER TABLE `fines` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `floors`
--

DROP TABLE IF EXISTS `floors`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `floors` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `floor_number` int(11) NOT NULL,
  `floor_name` varchar(160) NOT NULL,
  `height_y` decimal(8,2) NOT NULL DEFAULT 0.00,
  `status` enum('active','maintenance') NOT NULL DEFAULT 'active',
  PRIMARY KEY (`id`),
  UNIQUE KEY `floor_number` (`floor_number`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `floors`
--

LOCK TABLES `floors` WRITE;
/*!40000 ALTER TABLE `floors` DISABLE KEYS */;
INSERT INTO `floors` (`id`, `floor_number`, `floor_name`, `height_y`, `status`) VALUES (1,1,'Ground Floor — Atrium, Check-in & CS/Math Stacks',0.00,'active'),(2,2,'Second Floor — Reading Hall, Engineering & Sciences',5.60,'active');
/*!40000 ALTER TABLE `floors` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `library_activity_history`
--

DROP TABLE IF EXISTS `library_activity_history`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `library_activity_history` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `student_id` int(11) DEFAULT NULL,
  `visit_id` int(11) DEFAULT NULL,
  `activity_type` varchar(64) NOT NULL,
  `entity_type` varchar(64) NOT NULL,
  `entity_id` varchar(64) NOT NULL,
  `description` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_hist_student` (`student_id`),
  KEY `idx_hist_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `library_activity_history`
--

LOCK TABLES `library_activity_history` WRITE;
/*!40000 ALTER TABLE `library_activity_history` DISABLE KEYS */;
/*!40000 ALTER TABLE `library_activity_history` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `library_layout`
--

DROP TABLE IF EXISTS `library_layout`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `library_layout` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `layout_code` varchar(64) NOT NULL,
  `name` varchar(160) NOT NULL,
  `building_width` decimal(8,2) NOT NULL DEFAULT 44.00,
  `building_depth` decimal(8,2) NOT NULL DEFAULT 34.00,
  `floor_height` decimal(8,2) NOT NULL DEFAULT 5.60,
  `furniture_json` longtext NOT NULL,
  `published` tinyint(1) NOT NULL DEFAULT 1,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `layout_code` (`layout_code`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `library_layout`
--

LOCK TABLES `library_layout` WRITE;
/*!40000 ALTER TABLE `library_layout` DISABLE KEYS */;
INSERT INTO `library_layout` (`id`, `layout_code`, `name`, `building_width`, `building_depth`, `floor_height`, `furniture_json`, `published`, `updated_at`) VALUES (1,'main-campus-library-v2','LIBRAVERSE Two-Floor Central University Library',44.00,34.00,5.60,'[{\"id\":\"furn-f1-checkin\",\"floorNumber\":1,\"type\":\"checkin_desk\",\"label\":\"LIBRARY STUDENT CHECK-IN\",\"zoneId\":\"zone-f1-entrance\",\"position\":{\"x\":-3.6,\"y\":0,\"z\":13.5},\"rotationY\":0,\"size\":{\"width\":2.6,\"height\":1.08,\"depth\":1.05}},{\"id\":\"furn-f1-checkout\",\"floorNumber\":1,\"type\":\"checkout_desk\",\"label\":\"LIBRARY EXIT & CHECKOUT\",\"zoneId\":\"zone-f1-entrance\",\"position\":{\"x\":3.6,\"y\":0,\"z\":13.5},\"rotationY\":0,\"size\":{\"width\":2.6,\"height\":1.08,\"depth\":1.05}},{\"id\":\"furn-f1-return\",\"floorNumber\":1,\"type\":\"return_desk\",\"label\":\"BOOK RETURN COUNTER\",\"zoneId\":\"zone-f1-entrance\",\"position\":{\"x\":8.4,\"y\":0,\"z\":13.5},\"rotationY\":0,\"size\":{\"width\":2.8,\"height\":1.08,\"depth\":1.1}},{\"id\":\"furn-f1-reception\",\"floorNumber\":1,\"type\":\"reception_counter\",\"label\":\"Reception & Librarian Issue/Return Desk\",\"zoneId\":\"zone-f1-entrance\",\"position\":{\"x\":-9.6,\"y\":0,\"z\":12.2},\"rotationY\":0,\"size\":{\"width\":3.6,\"height\":1.08,\"depth\":1.2}},{\"id\":\"furn-f1-info\",\"floorNumber\":1,\"type\":\"info_desk\",\"label\":\"Library Information Desk\",\"zoneId\":\"zone-f1-entrance\",\"position\":{\"x\":13.6,\"y\":0,\"z\":12.2},\"rotationY\":0,\"size\":{\"width\":3.2,\"height\":1.05,\"depth\":1.1}},{\"id\":\"furn-f1-news\",\"floorNumber\":1,\"type\":\"newspaper_stand\",\"label\":\"Daily Newspapers & Magazines\",\"zoneId\":\"zone-f1-east\",\"position\":{\"x\":16.5,\"y\":0,\"z\":-1.4},\"rotationY\":0,\"size\":{\"width\":2.2,\"height\":1.35,\"depth\":0.75}},{\"id\":\"furn-f1-pc-1\",\"floorNumber\":1,\"type\":\"computer_desk\",\"label\":\"F1 Terminal 01\",\"zoneId\":\"zone-f1-digital\",\"position\":{\"x\":-18.2,\"y\":0,\"z\":11.4},\"rotationY\":0,\"size\":{\"width\":1.5,\"height\":0.76,\"depth\":0.85},\"chairCount\":1},{\"id\":\"furn-f1-pc-2\",\"floorNumber\":1,\"type\":\"computer_desk\",\"label\":\"F1 Terminal 02\",\"zoneId\":\"zone-f1-digital\",\"position\":{\"x\":-15.4,\"y\":0,\"z\":11.4},\"rotationY\":0,\"size\":{\"width\":1.5,\"height\":0.76,\"depth\":0.85},\"chairCount\":1},{\"id\":\"furn-f1-pc-3\",\"floorNumber\":1,\"type\":\"computer_desk\",\"label\":\"F1 Terminal 03\",\"zoneId\":\"zone-f1-digital\",\"position\":{\"x\":-18.2,\"y\":0,\"z\":14.3},\"rotationY\":3.141592653589793,\"size\":{\"width\":1.5,\"height\":0.76,\"depth\":0.85},\"chairCount\":1},{\"id\":\"furn-f1-pc-4\",\"floorNumber\":1,\"type\":\"computer_desk\",\"label\":\"F1 Terminal 04\",\"zoneId\":\"zone-f1-digital\",\"position\":{\"x\":-15.4,\"y\":0,\"z\":14.3},\"rotationY\":3.141592653589793,\"size\":{\"width\":1.5,\"height\":0.76,\"depth\":0.85},\"chairCount\":1},{\"id\":\"furn-f1-tbl-1\",\"floorNumber\":1,\"type\":\"study_table\",\"label\":\"F1 North Table 01\",\"zoneId\":\"zone-f1-reading\",\"position\":{\"x\":-16.5,\"y\":0,\"z\":-13.2},\"rotationY\":0,\"size\":{\"width\":2.4,\"height\":0.76,\"depth\":1.2},\"chairCount\":4},{\"id\":\"furn-f1-tbl-2\",\"floorNumber\":1,\"type\":\"study_table\",\"label\":\"F1 North Table 02\",\"zoneId\":\"zone-f1-reading\",\"position\":{\"x\":-10.5,\"y\":0,\"z\":-13.2},\"rotationY\":0,\"size\":{\"width\":2.4,\"height\":0.76,\"depth\":1.2},\"chairCount\":4},{\"id\":\"furn-f1-tbl-3\",\"floorNumber\":1,\"type\":\"study_table\",\"label\":\"F1 North Table 03\",\"zoneId\":\"zone-f1-reading\",\"position\":{\"x\":10.5,\"y\":0,\"z\":-13.2},\"rotationY\":0,\"size\":{\"width\":2.4,\"height\":0.76,\"depth\":1.2},\"chairCount\":4},{\"id\":\"furn-f1-tbl-4\",\"floorNumber\":1,\"type\":\"study_table\",\"label\":\"F1 North Table 04\",\"zoneId\":\"zone-f1-reading\",\"position\":{\"x\":16.5,\"y\":0,\"z\":-13.2},\"rotationY\":0,\"size\":{\"width\":2.4,\"height\":0.76,\"depth\":1.2},\"chairCount\":4},{\"id\":\"furn-f1-tbl-5\",\"floorNumber\":1,\"type\":\"study_table\",\"label\":\"F1 East Alcove Table 01\",\"zoneId\":\"zone-f1-east\",\"position\":{\"x\":11,\"y\":0,\"z\":4.6},\"rotationY\":0,\"size\":{\"width\":2.4,\"height\":0.76,\"depth\":1.2},\"chairCount\":4},{\"id\":\"furn-f1-tbl-6\",\"floorNumber\":1,\"type\":\"study_table\",\"label\":\"F1 East Alcove Table 02\",\"zoneId\":\"zone-f1-east\",\"position\":{\"x\":16.5,\"y\":0,\"z\":4.6},\"rotationY\":0,\"size\":{\"width\":2.4,\"height\":0.76,\"depth\":1.2},\"chairCount\":4},{\"id\":\"furn-f1-tbl-7\",\"floorNumber\":1,\"type\":\"study_table\",\"label\":\"F1 Quiet Reading Table 03\",\"zoneId\":\"zone-f1-east\",\"position\":{\"x\":16.5,\"y\":0,\"z\":-6.8},\"rotationY\":0,\"size\":{\"width\":2.4,\"height\":0.76,\"depth\":1.2},\"chairCount\":4},{\"id\":\"furn-f1-tbl-8\",\"floorNumber\":1,\"type\":\"study_table\",\"label\":\"F1 Duo Study Table 04\",\"zoneId\":\"zone-f1-east\",\"position\":{\"x\":11,\"y\":0,\"z\":-6.8},\"rotationY\":0,\"size\":{\"width\":1.5,\"height\":0.76,\"depth\":0.96},\"chairCount\":2},{\"id\":\"furn-f1-tbl-9\",\"floorNumber\":1,\"type\":\"study_table\",\"label\":\"F1 Solo Study Desk 01\",\"zoneId\":\"zone-f1-east\",\"position\":{\"x\":11,\"y\":0,\"z\":1.5},\"rotationY\":0,\"size\":{\"width\":1.25,\"height\":0.76,\"depth\":0.8},\"chairCount\":1},{\"id\":\"furn-f1-tbl-10\",\"floorNumber\":1,\"type\":\"study_table\",\"label\":\"F1 Solo Study Desk 02\",\"zoneId\":\"zone-f1-east\",\"position\":{\"x\":14.2,\"y\":0,\"z\":1.5},\"rotationY\":0,\"size\":{\"width\":1.25,\"height\":0.76,\"depth\":0.8},\"chairCount\":1},{\"id\":\"furn-pillar-1\",\"floorNumber\":1,\"type\":\"pillar\",\"label\":\"Atrium Pillar SW\",\"zoneId\":\"zone-f1-entrance\",\"position\":{\"x\":-2.2,\"y\":0,\"z\":12.6},\"rotationY\":0,\"size\":{\"width\":0.6,\"height\":11.2,\"depth\":0.6}},{\"id\":\"furn-pillar-2\",\"floorNumber\":1,\"type\":\"pillar\",\"label\":\"Atrium Pillar SE\",\"zoneId\":\"zone-f1-entrance\",\"position\":{\"x\":2.2,\"y\":0,\"z\":12.6},\"rotationY\":0,\"size\":{\"width\":0.6,\"height\":11.2,\"depth\":0.6}},{\"id\":\"furn-pillar-3\",\"floorNumber\":1,\"type\":\"pillar\",\"label\":\"Gallery Pillar NW\",\"zoneId\":\"zone-f1-reading\",\"position\":{\"x\":-2.6,\"y\":0,\"z\":-9.6},\"rotationY\":0,\"size\":{\"width\":0.6,\"height\":11.2,\"depth\":0.6}},{\"id\":\"furn-pillar-4\",\"floorNumber\":1,\"type\":\"pillar\",\"label\":\"Gallery Pillar NE\",\"zoneId\":\"zone-f1-reading\",\"position\":{\"x\":2.6,\"y\":0,\"z\":-9.6},\"rotationY\":0,\"size\":{\"width\":0.6,\"height\":11.2,\"depth\":0.6}},{\"id\":\"furn-plant-1\",\"floorNumber\":1,\"type\":\"plant\",\"label\":\"Lobby Planter West\",\"zoneId\":\"zone-f1-entrance\",\"position\":{\"x\":-6.2,\"y\":0,\"z\":15.2},\"rotationY\":0,\"size\":{\"width\":0.75,\"height\":1.5,\"depth\":0.75}},{\"id\":\"furn-plant-2\",\"floorNumber\":1,\"type\":\"plant\",\"label\":\"Lobby Planter East\",\"zoneId\":\"zone-f1-entrance\",\"position\":{\"x\":6.2,\"y\":0,\"z\":15.2},\"rotationY\":0,\"size\":{\"width\":0.75,\"height\":1.5,\"depth\":0.75}},{\"id\":\"furn-f2-hall-1\",\"floorNumber\":2,\"type\":\"study_table\",\"label\":\"F2 Reading Hall Table 01\",\"zoneId\":\"zone-f2-reading\",\"position\":{\"x\":-16.5,\"y\":5.6,\"z\":-13.2},\"rotationY\":0,\"size\":{\"width\":2.4,\"height\":0.76,\"depth\":1.2},\"chairCount\":4},{\"id\":\"furn-f2-hall-2\",\"floorNumber\":2,\"type\":\"study_table\",\"label\":\"F2 Reading Hall Table 02\",\"zoneId\":\"zone-f2-reading\",\"position\":{\"x\":-10.5,\"y\":5.6,\"z\":-13.2},\"rotationY\":0,\"size\":{\"width\":2.4,\"height\":0.76,\"depth\":1.2},\"chairCount\":4},{\"id\":\"furn-f2-hall-3\",\"floorNumber\":2,\"type\":\"study_table\",\"label\":\"F2 Reading Hall Table 03\",\"zoneId\":\"zone-f2-reading\",\"position\":{\"x\":-4.5,\"y\":5.6,\"z\":-13.2},\"rotationY\":0,\"size\":{\"width\":2.4,\"height\":0.76,\"depth\":1.2},\"chairCount\":4},{\"id\":\"furn-f2-hall-4\",\"floorNumber\":2,\"type\":\"study_table\",\"label\":\"F2 Reading Hall Table 04\",\"zoneId\":\"zone-f2-reading\",\"position\":{\"x\":4.5,\"y\":5.6,\"z\":-13.2},\"rotationY\":0,\"size\":{\"width\":2.4,\"height\":0.76,\"depth\":1.2},\"chairCount\":4},{\"id\":\"furn-f2-hall-5\",\"floorNumber\":2,\"type\":\"study_table\",\"label\":\"F2 Reading Hall Table 05\",\"zoneId\":\"zone-f2-reading\",\"position\":{\"x\":10.5,\"y\":5.6,\"z\":-13.2},\"rotationY\":0,\"size\":{\"width\":2.4,\"height\":0.76,\"depth\":1.2},\"chairCount\":4},{\"id\":\"furn-f2-hall-6\",\"floorNumber\":2,\"type\":\"study_table\",\"label\":\"F2 Reading Hall Table 06\",\"zoneId\":\"zone-f2-reading\",\"position\":{\"x\":16.5,\"y\":5.6,\"z\":-13.2},\"rotationY\":0,\"size\":{\"width\":2.4,\"height\":0.76,\"depth\":1.2},\"chairCount\":4},{\"id\":\"furn-f2-cubicle-1\",\"floorNumber\":2,\"type\":\"cubicle_desk\",\"label\":\"Quiet Cubicle 01\",\"zoneId\":\"zone-f2-quiet\",\"position\":{\"x\":-18.2,\"y\":5.6,\"z\":-7.5},\"rotationY\":0,\"size\":{\"width\":1.35,\"height\":1.22,\"depth\":0.8},\"chairCount\":1},{\"id\":\"furn-f2-cubicle-2\",\"floorNumber\":2,\"type\":\"cubicle_desk\",\"label\":\"Quiet Cubicle 02\",\"zoneId\":\"zone-f2-quiet\",\"position\":{\"x\":-15.6,\"y\":5.6,\"z\":-7.5},\"rotationY\":0,\"size\":{\"width\":1.35,\"height\":1.22,\"depth\":0.8},\"chairCount\":1},{\"id\":\"furn-f2-cubicle-3\",\"floorNumber\":2,\"type\":\"cubicle_desk\",\"label\":\"Quiet Cubicle 03\",\"zoneId\":\"zone-f2-quiet\",\"position\":{\"x\":-13,\"y\":5.6,\"z\":-7.5},\"rotationY\":0,\"size\":{\"width\":1.35,\"height\":1.22,\"depth\":0.8},\"chairCount\":1},{\"id\":\"furn-f2-cubicle-4\",\"floorNumber\":2,\"type\":\"cubicle_desk\",\"label\":\"Quiet Cubicle 04\",\"zoneId\":\"zone-f2-quiet\",\"position\":{\"x\":13,\"y\":5.6,\"z\":-7.5},\"rotationY\":0,\"size\":{\"width\":1.35,\"height\":1.22,\"depth\":0.8},\"chairCount\":1},{\"id\":\"furn-f2-cubicle-5\",\"floorNumber\":2,\"type\":\"cubicle_desk\",\"label\":\"Quiet Cubicle 05\",\"zoneId\":\"zone-f2-quiet\",\"position\":{\"x\":15.6,\"y\":5.6,\"z\":-7.5},\"rotationY\":0,\"size\":{\"width\":1.35,\"height\":1.22,\"depth\":0.8},\"chairCount\":1},{\"id\":\"furn-f2-cubicle-6\",\"floorNumber\":2,\"type\":\"cubicle_desk\",\"label\":\"Quiet Cubicle 06\",\"zoneId\":\"zone-f2-quiet\",\"position\":{\"x\":18.2,\"y\":5.6,\"z\":-7.5},\"rotationY\":0,\"size\":{\"width\":1.35,\"height\":1.22,\"depth\":0.8},\"chairCount\":1},{\"id\":\"furn-f2-cubicle-7\",\"floorNumber\":2,\"type\":\"cubicle_desk\",\"label\":\"Quiet Cubicle 07\",\"zoneId\":\"zone-f2-quiet\",\"position\":{\"x\":-18.2,\"y\":5.6,\"z\":11.2},\"rotationY\":0,\"size\":{\"width\":1.35,\"height\":1.22,\"depth\":0.8},\"chairCount\":1},{\"id\":\"furn-f2-cubicle-8\",\"floorNumber\":2,\"type\":\"cubicle_desk\",\"label\":\"Quiet Cubicle 08\",\"zoneId\":\"zone-f2-quiet\",\"position\":{\"x\":-15.6,\"y\":5.6,\"z\":11.2},\"rotationY\":0,\"size\":{\"width\":1.35,\"height\":1.22,\"depth\":0.8},\"chairCount\":1},{\"id\":\"furn-f2-cubicle-9\",\"floorNumber\":2,\"type\":\"cubicle_desk\",\"label\":\"Quiet Cubicle 09\",\"zoneId\":\"zone-f2-quiet\",\"position\":{\"x\":-13,\"y\":5.6,\"z\":11.2},\"rotationY\":0,\"size\":{\"width\":1.35,\"height\":1.22,\"depth\":0.8},\"chairCount\":1},{\"id\":\"furn-f2-cubicle-10\",\"floorNumber\":2,\"type\":\"cubicle_desk\",\"label\":\"Quiet Cubicle 10\",\"zoneId\":\"zone-f2-quiet\",\"position\":{\"x\":-18.2,\"y\":5.6,\"z\":14.2},\"rotationY\":3.141592653589793,\"size\":{\"width\":1.35,\"height\":1.22,\"depth\":0.8},\"chairCount\":1},{\"id\":\"furn-f2-cubicle-11\",\"floorNumber\":2,\"type\":\"cubicle_desk\",\"label\":\"Quiet Cubicle 11\",\"zoneId\":\"zone-f2-quiet\",\"position\":{\"x\":-15.6,\"y\":5.6,\"z\":14.2},\"rotationY\":3.141592653589793,\"size\":{\"width\":1.35,\"height\":1.22,\"depth\":0.8},\"chairCount\":1},{\"id\":\"furn-f2-cubicle-12\",\"floorNumber\":2,\"type\":\"cubicle_desk\",\"label\":\"Quiet Cubicle 12\",\"zoneId\":\"zone-f2-quiet\",\"position\":{\"x\":-13,\"y\":5.6,\"z\":14.2},\"rotationY\":3.141592653589793,\"size\":{\"width\":1.35,\"height\":1.22,\"depth\":0.8},\"chairCount\":1},{\"id\":\"furn-f2-pc-1\",\"floorNumber\":2,\"type\":\"computer_desk\",\"label\":\"F2 Computer Desk 01\",\"zoneId\":\"zone-f2-digital\",\"position\":{\"x\":-9.8,\"y\":5.6,\"z\":11.2},\"rotationY\":0,\"size\":{\"width\":1.45,\"height\":0.76,\"depth\":0.85},\"chairCount\":1},{\"id\":\"furn-f2-pc-2\",\"floorNumber\":2,\"type\":\"computer_desk\",\"label\":\"F2 Computer Desk 02\",\"zoneId\":\"zone-f2-digital\",\"position\":{\"x\":-7.8,\"y\":5.6,\"z\":11.2},\"rotationY\":0,\"size\":{\"width\":1.45,\"height\":0.76,\"depth\":0.85},\"chairCount\":1},{\"id\":\"furn-f2-pc-3\",\"floorNumber\":2,\"type\":\"computer_desk\",\"label\":\"F2 Computer Desk 03\",\"zoneId\":\"zone-f2-digital\",\"position\":{\"x\":-5.8,\"y\":5.6,\"z\":11.2},\"rotationY\":0,\"size\":{\"width\":1.45,\"height\":0.76,\"depth\":0.85},\"chairCount\":1},{\"id\":\"furn-f2-pc-4\",\"floorNumber\":2,\"type\":\"computer_desk\",\"label\":\"F2 Computer Desk 04\",\"zoneId\":\"zone-f2-digital\",\"position\":{\"x\":-9.8,\"y\":5.6,\"z\":14.2},\"rotationY\":3.141592653589793,\"size\":{\"width\":1.45,\"height\":0.76,\"depth\":0.85},\"chairCount\":1},{\"id\":\"furn-f2-pc-5\",\"floorNumber\":2,\"type\":\"computer_desk\",\"label\":\"F2 Computer Desk 05\",\"zoneId\":\"zone-f2-digital\",\"position\":{\"x\":-7.8,\"y\":5.6,\"z\":14.2},\"rotationY\":3.141592653589793,\"size\":{\"width\":1.45,\"height\":0.76,\"depth\":0.85},\"chairCount\":1},{\"id\":\"furn-f2-pc-6\",\"floorNumber\":2,\"type\":\"computer_desk\",\"label\":\"F2 Computer Desk 06\",\"zoneId\":\"zone-f2-digital\",\"position\":{\"x\":-5.8,\"y\":5.6,\"z\":14.2},\"rotationY\":3.141592653589793,\"size\":{\"width\":1.45,\"height\":0.76,\"depth\":0.85},\"chairCount\":1},{\"id\":\"furn-f2-group-1\",\"floorNumber\":2,\"type\":\"group_table\",\"label\":\"F2 Group Study Pod A\",\"zoneId\":\"zone-f2-group\",\"position\":{\"x\":14.5,\"y\":5.6,\"z\":10.6},\"rotationY\":0,\"size\":{\"width\":2.8,\"height\":0.76,\"depth\":1.35},\"chairCount\":6},{\"id\":\"furn-f2-group-2\",\"floorNumber\":2,\"type\":\"group_table\",\"label\":\"F2 Group Study Pod B\",\"zoneId\":\"zone-f2-group\",\"position\":{\"x\":14.5,\"y\":5.6,\"z\":14.2},\"rotationY\":0,\"size\":{\"width\":2.8,\"height\":0.76,\"depth\":1.35},\"chairCount\":6}]',1,'2026-12-17 19:39:25');
/*!40000 ALTER TABLE `library_layout` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `library_settings`
--

DROP TABLE IF EXISTS `library_settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `library_settings` (
  `id` int(11) NOT NULL,
  `library_name` varchar(160) NOT NULL DEFAULT 'LIBRAVERSE Smart College Library',
  `contact_email` varchar(190) NOT NULL DEFAULT 'library@libraverse.edu',
  `contact_phone` varchar(64) NOT NULL DEFAULT '+91-80-4092-1100',
  `campus_address` varchar(255) NOT NULL DEFAULT 'Central Knowledge Block, Main University Campus',
  `return_desk_location` varchar(160) NOT NULL DEFAULT 'Ground Floor (Floor 1) — East Atrium Book Return Counter',
  `late_policy_summary` varchar(255) NOT NULL DEFAULT 'Late fee applies per overdue day as per book tariff (default ₹5/day).',
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `library_settings`
--

LOCK TABLES `library_settings` WRITE;
/*!40000 ALTER TABLE `library_settings` DISABLE KEYS */;
INSERT INTO `library_settings` (`id`, `library_name`, `contact_email`, `contact_phone`, `campus_address`, `return_desk_location`, `late_policy_summary`, `updated_at`) VALUES (1,'LIBRAVERSE Smart College Library','library@libraverse.edu','+91-80-4092-1100','Central Knowledge Block, Main University Campus','Ground Floor (Floor 1) — East Atrium Book Return Counter','Late fee applies per overdue day as per book tariff (default ₹5/day).','2026-12-17 19:34:36');
/*!40000 ALTER TABLE `library_settings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `library_visits`
--

DROP TABLE IF EXISTS `library_visits`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `library_visits` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `student_id` int(11) NOT NULL,
  `entry_time` timestamp NOT NULL DEFAULT current_timestamp(),
  `exit_time` timestamp NULL DEFAULT NULL,
  `visit_status` enum('active','checked_out') NOT NULL DEFAULT 'active',
  `is_seated` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_visits_student_status` (`student_id`,`visit_status`),
  KEY `idx_visits_entry` (`entry_time`),
  CONSTRAINT `fk_visit_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `library_visits`
--

LOCK TABLES `library_visits` WRITE;
/*!40000 ALTER TABLE `library_visits` DISABLE KEYS */;
INSERT INTO `library_visits` (`id`, `student_id`, `entry_time`, `exit_time`, `visit_status`, `is_seated`) VALUES (1,2,'2026-12-17 19:39:25',NULL,'active',1),(2,5,'2026-12-17 19:39:25',NULL,'active',1);
/*!40000 ALTER TABLE `library_visits` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `library_zones`
--

DROP TABLE IF EXISTS `library_zones`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `library_zones` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `zone_code` varchar(64) NOT NULL,
  `floor_id` int(11) NOT NULL,
  `name` varchar(140) NOT NULL,
  `short_code` varchar(24) NOT NULL,
  `description` text DEFAULT NULL,
  `color` varchar(24) NOT NULL DEFAULT '#38bdf8',
  `min_x` decimal(8,2) NOT NULL,
  `max_x` decimal(8,2) NOT NULL,
  `min_z` decimal(8,2) NOT NULL,
  `max_z` decimal(8,2) NOT NULL,
  `center_x` decimal(8,2) NOT NULL,
  `center_z` decimal(8,2) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `zone_code` (`zone_code`),
  KEY `idx_zones_floor` (`floor_id`),
  CONSTRAINT `fk_zone_floor` FOREIGN KEY (`floor_id`) REFERENCES `floors` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `library_zones`
--

LOCK TABLES `library_zones` WRITE;
/*!40000 ALTER TABLE `library_zones` DISABLE KEYS */;
INSERT INTO `library_zones` (`id`, `zone_code`, `floor_id`, `name`, `short_code`, `description`, `color`, `min_x`, `max_x`, `min_z`, `max_z`, `center_x`, `center_z`) VALUES (1,'zone-f1-entrance',1,'Atrium, Check-in & Checkout Lobby','F1-ENT','Main glass entrance, student USN check-in desk, exit checkout desk, and reception.','#38bdf8',-12.00,12.00,7.50,17.00,0.00,12.60),(2,'zone-f1-cs',1,'Computer Science & Math Stacks','F1-CS','Computer Science, Programming, Mathematics, and Reference archives.','#06b6d4',-22.00,-2.00,-9.00,7.50,-11.50,1.50),(3,'zone-f1-reading',1,'Floor 1 Quiet Study & Periodicals','F1-READ','Ground floor reading tables, quiet study seats, and magazines.','#34d399',-22.00,22.00,-17.00,-8.50,0.00,-13.20),(4,'zone-f1-digital',1,'Floor 1 Digital Terminals','F1-TECH','Ground floor computer research workstations.','#a78bfa',-22.00,-12.00,7.50,17.00,-16.50,12.60),(5,'zone-f1-east',1,'Floor 1 Study Alcove','F1-STUDY','East wing study tables and reference reading area.','#10b981',2.00,22.00,-8.50,7.50,13.50,1.50),(6,'zone-f2-reading',2,'Floor 2 Grand Reading Hall','F2-HALL','Sunlit panoramic reading tables overlooking campus north.','#38bdf8',-22.00,22.00,-17.00,-9.50,0.00,-13.20),(7,'zone-f2-quiet',2,'Quiet Study Cubicles','F2-QUIET','Individual partitioned focus cubicles for silent study.','#34d399',-22.00,-11.50,-9.50,17.00,-16.50,11.50),(8,'zone-f2-eng',2,'Engineering & Sciences Stacks','F2-ENG','Physics, Chemistry, Electronics, Mechanical, Civil & Python stacks.','#818cf8',-11.50,22.00,-9.50,7.50,11.50,1.50),(9,'zone-f2-digital',2,'Floor 2 Computer Study Area','F2-COMP','Upstairs engineering CAD & coding computer terminals.','#c084fc',-11.50,-4.50,7.50,17.00,-7.80,12.60),(10,'zone-f2-group',2,'Collaborative Group Study','F2-GROUP','Second-floor team project tables and group study pods.','#f59e0b',6.00,22.00,7.50,17.00,14.50,12.40);
/*!40000 ALTER TABLE `library_zones` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `payments`
--

DROP TABLE IF EXISTS `payments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `payments` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `student_id` int(11) NOT NULL,
  `borrow_record_id` int(11) DEFAULT NULL,
  `payment_type` enum('RENTAL','LATE_FINE','DAMAGE_FEE') NOT NULL,
  `payment_method` enum('CASH','ONLINE_DEMO') NOT NULL,
  `amount` decimal(10,2) NOT NULL DEFAULT 0.00,
  `transaction_id` varchar(80) NOT NULL,
  `idempotency_key` varchar(100) DEFAULT NULL,
  `payment_status` enum('PENDING','PAID','FAILED') NOT NULL DEFAULT 'PAID',
  `paid_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `payment_metadata` longtext DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `transaction_id` (`transaction_id`),
  UNIQUE KEY `idempotency_key` (`idempotency_key`),
  KEY `fk_pay_borrow` (`borrow_record_id`),
  KEY `idx_pay_student` (`student_id`),
  KEY `idx_pay_type_method` (`payment_type`,`payment_method`),
  CONSTRAINT `fk_pay_borrow` FOREIGN KEY (`borrow_record_id`) REFERENCES `borrow_records` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_pay_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `payments`
--

LOCK TABLES `payments` WRITE;
/*!40000 ALTER TABLE `payments` DISABLE KEYS */;
INSERT INTO `payments` (`id`, `student_id`, `borrow_record_id`, `payment_type`, `payment_method`, `amount`, `transaction_id`, `idempotency_key`, `payment_status`, `paid_at`, `payment_metadata`) VALUES (1,1,1,'RENTAL','ONLINE_DEMO',20.00,'TXN-SEED-BRW-1001','seed-BRW-1001','PAID','2026-12-17 19:39:25',NULL),(2,1,2,'RENTAL','CASH',20.00,'TXN-SEED-BRW-1002','seed-BRW-1002','PAID','2026-12-17 19:39:25',NULL),(3,2,3,'RENTAL','ONLINE_DEMO',20.00,'TXN-SEED-BRW-1003','seed-BRW-1003','PAID','2026-12-17 19:39:25',NULL),(4,1,4,'RENTAL','CASH',10.00,'TXN-SEED-BRW-1004','seed-BRW-1004','PAID','2026-12-17 19:39:25',NULL),(5,3,5,'RENTAL','CASH',10.00,'TXN-SEED-BRW-1005','seed-BRW-1005','PAID','2026-12-17 19:39:25',NULL);
/*!40000 ALTER TABLE `payments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `reservations`
--

DROP TABLE IF EXISTS `reservations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `reservations` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `reservation_code` varchar(32) NOT NULL,
  `book_id` int(11) NOT NULL,
  `student_id` int(11) NOT NULL,
  `requested_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `expires_at` datetime NOT NULL,
  `status` enum('pending','ready','fulfilled','cancelled') NOT NULL DEFAULT 'pending',
  PRIMARY KEY (`id`),
  UNIQUE KEY `reservation_code` (`reservation_code`),
  KEY `fk_res_book` (`book_id`),
  KEY `idx_res_student` (`student_id`),
  CONSTRAINT `fk_res_book` FOREIGN KEY (`book_id`) REFERENCES `books` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_res_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `reservations`
--

LOCK TABLES `reservations` WRITE;
/*!40000 ALTER TABLE `reservations` DISABLE KEYS */;
INSERT INTO `reservations` (`id`, `reservation_code`, `book_id`, `student_id`, `requested_at`, `expires_at`, `status`) VALUES (1,'RES-201',40,1,'2026-12-17 19:39:25','2026-12-19 18:00:00','ready'),(2,'RES-202',26,4,'2026-12-17 19:39:25','2026-12-20 18:00:00','pending');
/*!40000 ALTER TABLE `reservations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `search_history`
--

DROP TABLE IF EXISTS `search_history`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `search_history` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `search_code` varchar(40) NOT NULL,
  `query_text` varchar(255) NOT NULL,
  `matched_book_id` int(11) DEFAULT NULL,
  `student_id` int(11) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `search_code` (`search_code`),
  KEY `idx_search_student` (`student_id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `search_history`
--

LOCK TABLES `search_history` WRITE;
/*!40000 ALTER TABLE `search_history` DISABLE KEYS */;
INSERT INTO `search_history` (`id`, `search_code`, `query_text`, `matched_book_id`, `student_id`, `created_at`) VALUES (1,'SRCH-01','Introduction to Java Programming',1,1,'2026-12-17 19:39:25'),(2,'SRCH-02','Python Programming',7,2,'2026-12-17 19:39:25'),(3,'SRCH-03','Cormen Algorithms',2,1,'2026-12-17 19:39:25');
/*!40000 ALTER TABLE `search_history` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `seat_bookings`
--

DROP TABLE IF EXISTS `seat_bookings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `seat_bookings` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `visit_id` int(11) NOT NULL,
  `student_id` int(11) NOT NULL,
  `seat_id` int(11) NOT NULL,
  `booking_time` timestamp NOT NULL DEFAULT current_timestamp(),
  `release_time` timestamp NULL DEFAULT NULL,
  `status` enum('active','released','cancelled') NOT NULL DEFAULT 'active',
  PRIMARY KEY (`id`),
  KEY `fk_booking_student` (`student_id`),
  KEY `idx_booking_seat_status` (`seat_id`,`status`),
  KEY `idx_booking_visit_status` (`visit_id`,`status`),
  CONSTRAINT `fk_booking_seat` FOREIGN KEY (`seat_id`) REFERENCES `seats` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_booking_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_booking_visit` FOREIGN KEY (`visit_id`) REFERENCES `library_visits` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `seat_bookings`
--

LOCK TABLES `seat_bookings` WRITE;
/*!40000 ALTER TABLE `seat_bookings` DISABLE KEYS */;
INSERT INTO `seat_bookings` (`id`, `visit_id`, `student_id`, `seat_id`, `booking_time`, `release_time`, `status`) VALUES (1,1,2,40,'2026-12-17 19:39:25',NULL,'active'),(2,2,5,18,'2026-12-17 19:39:25',NULL,'active');
/*!40000 ALTER TABLE `seat_bookings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `seats`
--

DROP TABLE IF EXISTS `seats`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `seats` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `seat_code` varchar(32) NOT NULL,
  `floor_id` int(11) NOT NULL,
  `zone_id` int(11) NOT NULL,
  `table_code` varchar(64) NOT NULL,
  `seat_type` enum('reading','quiet_cubicle','group_study','computer_desk') NOT NULL DEFAULT 'reading',
  `position_x` decimal(8,2) NOT NULL,
  `position_y` decimal(8,2) NOT NULL,
  `position_z` decimal(8,2) NOT NULL,
  `facing_yaw` decimal(8,4) NOT NULL DEFAULT 0.0000,
  `status` enum('available','occupied','reserved','maintenance') NOT NULL DEFAULT 'available',
  PRIMARY KEY (`id`),
  UNIQUE KEY `seat_code` (`seat_code`),
  KEY `fk_seat_zone` (`zone_id`),
  KEY `idx_seats_floor_status` (`floor_id`,`status`),
  KEY `idx_seats_code` (`seat_code`),
  CONSTRAINT `fk_seat_floor` FOREIGN KEY (`floor_id`) REFERENCES `floors` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_seat_zone` FOREIGN KEY (`zone_id`) REFERENCES `library_zones` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=91 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `seats`
--

LOCK TABLES `seats` WRITE;
/*!40000 ALTER TABLE `seats` DISABLE KEYS */;
INSERT INTO `seats` (`id`, `seat_code`, `floor_id`, `zone_id`, `table_code`, `seat_type`, `position_x`, `position_y`, `position_z`, `facing_yaw`, `status`) VALUES (1,'F1-A01',1,3,'furn-f1-tbl-1','reading',-17.15,0.00,-12.35,3.1416,'available'),(2,'F1-A02',1,3,'furn-f1-tbl-1','reading',-15.85,0.00,-12.35,3.1416,'available'),(3,'F1-A03',1,3,'furn-f1-tbl-1','reading',-17.15,0.00,-14.05,0.0000,'available'),(4,'F1-A04',1,3,'furn-f1-tbl-1','reading',-15.85,0.00,-14.05,0.0000,'available'),(5,'F1-A05',1,3,'furn-f1-tbl-2','reading',-11.15,0.00,-12.35,3.1416,'available'),(6,'F1-A06',1,3,'furn-f1-tbl-2','reading',-9.85,0.00,-12.35,3.1416,'available'),(7,'F1-A07',1,3,'furn-f1-tbl-2','reading',-11.15,0.00,-14.05,0.0000,'available'),(8,'F1-A08',1,3,'furn-f1-tbl-2','reading',-9.85,0.00,-14.05,0.0000,'available'),(9,'F1-A09',1,3,'furn-f1-tbl-3','reading',9.85,0.00,-12.35,3.1416,'available'),(10,'F1-A10',1,3,'furn-f1-tbl-3','reading',11.15,0.00,-12.35,3.1416,'available'),(11,'F1-A11',1,3,'furn-f1-tbl-3','reading',9.85,0.00,-14.05,0.0000,'available'),(12,'F1-A12',1,3,'furn-f1-tbl-3','reading',11.15,0.00,-14.05,0.0000,'available'),(13,'F1-A13',1,3,'furn-f1-tbl-4','reading',15.85,0.00,-12.35,3.1416,'available'),(14,'F1-A14',1,3,'furn-f1-tbl-4','reading',17.15,0.00,-12.35,3.1416,'available'),(15,'F1-A15',1,3,'furn-f1-tbl-4','reading',15.85,0.00,-14.05,0.0000,'available'),(16,'F1-A16',1,3,'furn-f1-tbl-4','reading',17.15,0.00,-14.05,0.0000,'available'),(17,'F1-B01',1,5,'furn-f1-tbl-5','reading',10.35,0.00,5.45,3.1416,'available'),(18,'F1-B02',1,5,'furn-f1-tbl-5','reading',11.65,0.00,5.45,3.1416,'occupied'),(19,'F1-B03',1,5,'furn-f1-tbl-5','reading',10.35,0.00,3.75,0.0000,'available'),(20,'F1-B04',1,5,'furn-f1-tbl-5','reading',11.65,0.00,3.75,0.0000,'available'),(21,'F1-B05',1,5,'furn-f1-tbl-6','reading',15.85,0.00,5.45,3.1416,'available'),(22,'F1-B06',1,5,'furn-f1-tbl-6','reading',17.15,0.00,5.45,3.1416,'available'),(23,'F1-B07',1,5,'furn-f1-tbl-6','reading',15.85,0.00,3.75,0.0000,'available'),(24,'F1-B08',1,5,'furn-f1-tbl-6','reading',17.15,0.00,3.75,0.0000,'available'),(25,'F1-B09',1,5,'furn-f1-tbl-7','reading',15.85,0.00,-5.95,3.1416,'available'),(26,'F1-B10',1,5,'furn-f1-tbl-7','reading',17.15,0.00,-5.95,3.1416,'available'),(27,'F1-B11',1,5,'furn-f1-tbl-7','reading',15.85,0.00,-7.65,0.0000,'available'),(28,'F1-B12',1,5,'furn-f1-tbl-7','reading',17.15,0.00,-7.65,0.0000,'available'),(29,'F1-B13',1,5,'furn-f1-tbl-8','reading',11.00,0.00,-6.04,3.1416,'available'),(30,'F1-B14',1,5,'furn-f1-tbl-8','reading',11.00,0.00,-7.56,0.0000,'available'),(31,'F1-B15',1,5,'furn-f1-tbl-9','reading',11.00,0.00,2.22,3.1416,'available'),(32,'F1-B16',1,5,'furn-f1-tbl-10','reading',14.20,0.00,2.22,3.1416,'available'),(33,'F1-C01',1,4,'furn-f1-pc-1','computer_desk',-18.20,0.00,12.12,3.1416,'available'),(34,'F1-C02',1,4,'furn-f1-pc-2','computer_desk',-15.40,0.00,12.12,3.1416,'available'),(35,'F1-C03',1,4,'furn-f1-pc-3','computer_desk',-18.20,0.00,13.58,6.2832,'available'),(36,'F1-C04',1,4,'furn-f1-pc-4','computer_desk',-15.40,0.00,13.58,6.2832,'available'),(37,'F2-A01',2,6,'furn-f2-hall-1','reading',-17.15,5.60,-12.35,3.1416,'available'),(38,'F2-A02',2,6,'furn-f2-hall-1','reading',-15.85,5.60,-12.35,3.1416,'available'),(39,'F2-A03',2,6,'furn-f2-hall-1','reading',-17.15,5.60,-14.05,0.0000,'available'),(40,'F2-A04',2,6,'furn-f2-hall-1','reading',-15.85,5.60,-14.05,0.0000,'occupied'),(41,'F2-A05',2,6,'furn-f2-hall-2','reading',-11.15,5.60,-12.35,3.1416,'available'),(42,'F2-A06',2,6,'furn-f2-hall-2','reading',-9.85,5.60,-12.35,3.1416,'available'),(43,'F2-A07',2,6,'furn-f2-hall-2','reading',-11.15,5.60,-14.05,0.0000,'available'),(44,'F2-A08',2,6,'furn-f2-hall-2','reading',-9.85,5.60,-14.05,0.0000,'available'),(45,'F2-A09',2,6,'furn-f2-hall-3','reading',-5.15,5.60,-12.35,3.1416,'available'),(46,'F2-A10',2,6,'furn-f2-hall-3','reading',-3.85,5.60,-12.35,3.1416,'available'),(47,'F2-A11',2,6,'furn-f2-hall-3','reading',-5.15,5.60,-14.05,0.0000,'available'),(48,'F2-A12',2,6,'furn-f2-hall-3','reading',-3.85,5.60,-14.05,0.0000,'available'),(49,'F2-A13',2,6,'furn-f2-hall-4','reading',3.85,5.60,-12.35,3.1416,'available'),(50,'F2-A14',2,6,'furn-f2-hall-4','reading',5.15,5.60,-12.35,3.1416,'available'),(51,'F2-A15',2,6,'furn-f2-hall-4','reading',3.85,5.60,-14.05,0.0000,'available'),(52,'F2-A16',2,6,'furn-f2-hall-4','reading',5.15,5.60,-14.05,0.0000,'available'),(53,'F2-A17',2,6,'furn-f2-hall-5','reading',9.85,5.60,-12.35,3.1416,'available'),(54,'F2-A18',2,6,'furn-f2-hall-5','reading',11.15,5.60,-12.35,3.1416,'available'),(55,'F2-A19',2,6,'furn-f2-hall-5','reading',9.85,5.60,-14.05,0.0000,'available'),(56,'F2-A20',2,6,'furn-f2-hall-5','reading',11.15,5.60,-14.05,0.0000,'available'),(57,'F2-A21',2,6,'furn-f2-hall-6','reading',15.85,5.60,-12.35,3.1416,'available'),(58,'F2-A22',2,6,'furn-f2-hall-6','reading',17.15,5.60,-12.35,3.1416,'available'),(59,'F2-A23',2,6,'furn-f2-hall-6','reading',15.85,5.60,-14.05,0.0000,'available'),(60,'F2-A24',2,6,'furn-f2-hall-6','reading',17.15,5.60,-14.05,0.0000,'available'),(61,'F2-B01',2,7,'furn-f2-cubicle-1','quiet_cubicle',-18.20,5.60,-6.78,3.1416,'available'),(62,'F2-B02',2,7,'furn-f2-cubicle-2','quiet_cubicle',-15.60,5.60,-6.78,3.1416,'available'),(63,'F2-B03',2,7,'furn-f2-cubicle-3','quiet_cubicle',-13.00,5.60,-6.78,3.1416,'available'),(64,'F2-B04',2,7,'furn-f2-cubicle-4','quiet_cubicle',13.00,5.60,-6.78,3.1416,'available'),(65,'F2-B05',2,7,'furn-f2-cubicle-5','quiet_cubicle',15.60,5.60,-6.78,3.1416,'available'),(66,'F2-B06',2,7,'furn-f2-cubicle-6','quiet_cubicle',18.20,5.60,-6.78,3.1416,'available'),(67,'F2-B07',2,7,'furn-f2-cubicle-7','quiet_cubicle',-18.20,5.60,11.92,3.1416,'available'),(68,'F2-B08',2,7,'furn-f2-cubicle-8','quiet_cubicle',-15.60,5.60,11.92,3.1416,'available'),(69,'F2-B09',2,7,'furn-f2-cubicle-9','quiet_cubicle',-13.00,5.60,11.92,3.1416,'available'),(70,'F2-B10',2,7,'furn-f2-cubicle-10','quiet_cubicle',-18.20,5.60,13.48,6.2832,'available'),(71,'F2-B11',2,7,'furn-f2-cubicle-11','quiet_cubicle',-15.60,5.60,13.48,6.2832,'available'),(72,'F2-B12',2,7,'furn-f2-cubicle-12','quiet_cubicle',-13.00,5.60,13.48,6.2832,'maintenance'),(73,'F2-C01',2,9,'furn-f2-pc-1','computer_desk',-9.80,5.60,11.92,3.1416,'available'),(74,'F2-C02',2,9,'furn-f2-pc-2','computer_desk',-7.80,5.60,11.92,3.1416,'available'),(75,'F2-C03',2,9,'furn-f2-pc-3','computer_desk',-5.80,5.60,11.92,3.1416,'available'),(76,'F2-C04',2,9,'furn-f2-pc-4','computer_desk',-9.80,5.60,13.48,6.2832,'available'),(77,'F2-C05',2,9,'furn-f2-pc-5','computer_desk',-7.80,5.60,13.48,6.2832,'available'),(78,'F2-C06',2,9,'furn-f2-pc-6','computer_desk',-5.80,5.60,13.48,6.2832,'available'),(79,'F2-D01',2,10,'furn-f2-group-1','group_study',13.65,5.60,11.54,3.1416,'available'),(80,'F2-D02',2,10,'furn-f2-group-1','group_study',14.50,5.60,11.54,3.1416,'available'),(81,'F2-D03',2,10,'furn-f2-group-1','group_study',15.35,5.60,11.54,3.1416,'available'),(82,'F2-D04',2,10,'furn-f2-group-1','group_study',13.65,5.60,9.66,0.0000,'available'),(83,'F2-D05',2,10,'furn-f2-group-1','group_study',14.50,5.60,9.66,0.0000,'available'),(84,'F2-D06',2,10,'furn-f2-group-1','group_study',15.35,5.60,9.66,0.0000,'available'),(85,'F2-D07',2,10,'furn-f2-group-2','group_study',13.65,5.60,15.14,3.1416,'available'),(86,'F2-D08',2,10,'furn-f2-group-2','group_study',14.50,5.60,15.14,3.1416,'available'),(87,'F2-D09',2,10,'furn-f2-group-2','group_study',15.35,5.60,15.14,3.1416,'available'),(88,'F2-D10',2,10,'furn-f2-group-2','group_study',13.65,5.60,13.26,0.0000,'available'),(89,'F2-D11',2,10,'furn-f2-group-2','group_study',14.50,5.60,13.26,0.0000,'available'),(90,'F2-D12',2,10,'furn-f2-group-2','group_study',15.35,5.60,13.26,0.0000,'available');
/*!40000 ALTER TABLE `seats` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `student_book_holds`
--

DROP TABLE IF EXISTS `student_book_holds`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `student_book_holds` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `student_id` int(11) NOT NULL,
  `visit_id` int(11) NOT NULL,
  `book_copy_id` int(11) NOT NULL,
  `held_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `released_at` timestamp NULL DEFAULT NULL,
  `status` enum('ACTIVE','CONVERTED','RELEASED') NOT NULL DEFAULT 'ACTIVE',
  PRIMARY KEY (`id`),
  KEY `fk_hold_visit` (`visit_id`),
  KEY `idx_hold_student_status` (`student_id`,`status`),
  KEY `idx_hold_copy_status` (`book_copy_id`,`status`),
  CONSTRAINT `fk_hold_copy` FOREIGN KEY (`book_copy_id`) REFERENCES `book_copies` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_hold_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_hold_visit` FOREIGN KEY (`visit_id`) REFERENCES `library_visits` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `student_book_holds`
--

LOCK TABLES `student_book_holds` WRITE;
/*!40000 ALTER TABLE `student_book_holds` DISABLE KEYS */;
/*!40000 ALTER TABLE `student_book_holds` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `students`
--

DROP TABLE IF EXISTS `students`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `students` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `student_code` varchar(32) NOT NULL,
  `usn` varchar(32) NOT NULL,
  `full_name` varchar(120) NOT NULL,
  `email` varchar(160) NOT NULL,
  `department` varchar(100) NOT NULL,
  `branch` varchar(40) NOT NULL,
  `semester` int(11) NOT NULL DEFAULT 1,
  `profile_image` varchar(500) DEFAULT '',
  `avatar_color` varchar(24) DEFAULT '#06b6d4',
  `status` enum('active','inactive') NOT NULL DEFAULT 'active',
  `favorite_books_json` longtext DEFAULT NULL,
  `recent_books_json` longtext DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `student_code` (`student_code`),
  UNIQUE KEY `usn` (`usn`),
  UNIQUE KEY `email` (`email`),
  KEY `idx_students_usn` (`usn`),
  KEY `idx_students_branch_sem` (`branch`,`semester`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `students`
--

LOCK TABLES `students` WRITE;
/*!40000 ALTER TABLE `students` DISABLE KEYS */;
INSERT INTO `students` (`id`, `student_code`, `usn`, `full_name`, `email`, `department`, `branch`, `semester`, `profile_image`, `avatar_color`, `status`, `favorite_books_json`, `recent_books_json`, `created_at`) VALUES (1,'STU001','1LV23CS014','Aarav Sharma','student@libraverse.edu','Computer Science','CSE',5,'','#06b6d4','active','[\"BK001\",\"BK006\",\"BK040\"]','[\"BK001\",\"BK002\",\"BK010\"]','2026-12-17 19:39:25'),(2,'STU002','1LV23IS028','Priya Nair','priya.nair@libraverse.edu','Information Science','ISE',5,'','#818cf8','active','[\"BK010\",\"BK040\"]','[\"BK009\",\"BK011\"]','2026-12-17 19:39:25'),(3,'STU003','1LV22ME041','Rohan Kulkarni','rohan.k@libraverse.edu','Mechanical Engineering','ME',7,'','#f59e0b','active','[\"BK030\",\"BK031\"]','[\"BK030\"]','2026-12-17 19:39:25'),(4,'STU004','1LV24EC009','Maya Patel','maya.patel@libraverse.edu','Electronics','ECE',3,'','#ec4899','active','[\"BK026\",\"BK027\"]','[\"BK026\",\"BK028\"]','2026-12-17 19:39:25'),(5,'STU005','1LV23CS042','Kabir Mehta','kabir.m@libraverse.edu','Computer Science','CSE',5,'','#10b981','active','[\"BK002\",\"BK007\"]','[\"BK007\"]','2026-12-17 19:39:25'),(6,'STU006','1LV24CV018','Sneha Reddy','sneha.r@libraverse.edu','Civil Engineering','CV',3,'','#eab308','active','[\"BK033\"]','[\"BK034\"]','2026-12-17 19:39:25');
/*!40000 ALTER TABLE `students` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-18  1:09:25
