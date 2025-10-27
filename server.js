const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const bodyParser = require('body-parser');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(bodyParser.json());
app.use(express.static('public'));

// Database setup
const dbPath = process.env.DATABASE_URL || './game.db';
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) console.error('Database error:', err);
    else console.log('Connected to SQLite database at', dbPath);
});

// Enable foreign keys
db.run('PRAGMA foreign_keys = ON');

// Initialize database tables
db.serialize(() => {
    // Players table
    db.run(`CREATE TABLE IF NOT EXISTS players (
        id TEXT PRIMARY KEY,
        username TEXT UNIQUE,
        password TEXT,
        gold INTEGER DEFAULT 5000,
        elixir INTEGER DEFAULT 5000,
        gems INTEGER DEFAULT 100,
        level INTEGER DEFAULT 1,
        trophies INTEGER DEFAULT 0,
        created_at INTEGER
    )`);

    // Base buildings table
    db.run(`CREATE TABLE IF NOT EXISTS buildings (
        id TEXT PRIMARY KEY,
        player_id TEXT,
        building_type TEXT,
        level INTEGER DEFAULT 1,
        grid_x INTEGER,
        grid_y INTEGER,
        health INTEGER,
        created_at INTEGER,
        FOREIGN KEY(player_id) REFERENCES players(id)
    )`);

    // Troops table (player's trained troops)
    db.run(`CREATE TABLE IF NOT EXISTS troops (
        id TEXT PRIMARY KEY,
        player_id TEXT,
        troop_type TEXT,
        level INTEGER DEFAULT 1,
        quantity INTEGER DEFAULT 0,
        created_at INTEGER,
        FOREIGN KEY(player_id) REFERENCES players(id)
    )`);

    // Raid history
    db.run(`CREATE TABLE IF NOT EXISTS raids (
        id TEXT PRIMARY KEY,
        attacker_id TEXT,
        defender_id TEXT,
        attacker_troops TEXT,
        result TEXT,
        gold_stolen INTEGER,
        elixir_stolen INTEGER,
        raid_time INTEGER,
        FOREIGN KEY(attacker_id) REFERENCES players(id),
        FOREIGN KEY(defender_id) REFERENCES players(id)
    )`);
});

// ==================== AUTH ====================
app.post('/api/auth/register', (req, res) => {
    const { username, password } = req.body;
    const playerId = uuidv4();
    const createdAt = Math.floor(Date.now() / 1000);

    db.run(
        `INSERT INTO players (id, username, password, created_at) VALUES (?, ?, ?, ?)`,
        [playerId, username, password, createdAt],
        function(err) {
            if (err) {
                return res.status(400).json({ error: 'Username already exists' });
            }
            
            // Initialize starting buildings and troops
            initializeNewPlayer(playerId);
            
            res.json({ playerId, username, message: 'Registration successful' });
        }
    );
});

app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body;

    db.get(
        `SELECT * FROM players WHERE username = ? AND password = ?`,
        [username, password],
        (err, row) => {
            if (err || !row) {
                return res.status(401).json({ error: 'Invalid credentials' });
            }
            res.json({ playerId: row.id, username: row.username });
        }
    );
});

// ==================== GAME STATE ====================
app.get('/api/game-state/:playerId', (req, res) => {
    const { playerId } = req.params;

    db.get(`SELECT * FROM players WHERE id = ?`, [playerId], (err, player) => {
        if (err || !player) {
            return res.status(404).json({ error: 'Player not found' });
        }

        // Get buildings
        db.all(`SELECT * FROM buildings WHERE player_id = ? ORDER BY grid_y, grid_x`, [playerId], (err, buildings) => {
            // Get troops
            db.all(`SELECT * FROM troops WHERE player_id = ?`, [playerId], (err, troops) => {
                res.json({
                    player,
                    buildings: buildings || [],
                    troops: troops || []
                });
            });
        });
    });
});

// ==================== BUILDING PLACEMENT ====================
app.post('/api/place-building', (req, res) => {
    const { playerId, buildingType, gridX, gridY } = req.body;
    const buildingId = uuidv4();
    const now = Math.floor(Date.now() / 1000);

    // Building costs and stats
    const buildingStats = {
        'townhall': { cost: 0, health: 500, width: 2, height: 2 },
        'gold_storage': { cost: 1000, health: 200, width: 2, height: 2 },
        'elixir_storage': { cost: 1000, health: 200, width: 2, height: 2 },
        'cannon': { cost: 500, health: 100, width: 1, height: 1 },
        'archer_tower': { cost: 800, health: 150, width: 1, height: 1 },
        'wall': { cost: 100, health: 80, width: 1, height: 1 },
        'barracks': { cost: 2000, health: 200, width: 2, height: 2 },
        'spell_factory': { cost: 3000, health: 200, width: 2, height: 2 }
    };

    const stats = buildingStats[buildingType];
    if (!stats) {
        return res.status(400).json({ error: 'Invalid building type' });
    }

    db.get(`SELECT * FROM players WHERE id = ?`, [playerId], (err, player) => {
        if (err || !player) return res.status(404).json({ error: 'Player not found' });

        if (player.gold < stats.cost) {
            return res.status(400).json({ error: 'Insufficient gold' });
        }

        // Deduct cost
        db.run(
            `UPDATE players SET gold = gold - ? WHERE id = ?`,
            [stats.cost, playerId],
            (err) => {
                if (err) return res.status(500).json({ error: 'Failed to place building' });

                // Create building
                db.run(
                    `INSERT INTO buildings (id, player_id, building_type, level, grid_x, grid_y, health, created_at) 
                     VALUES (?, ?, ?, 1, ?, ?, ?, ?)`,
                    [buildingId, playerId, buildingType, gridX, gridY, stats.health, now],
                    (err) => {
                        if (err) return res.status(500).json({ error: 'Failed to create building' });
                        res.json({ buildingId, buildingType, gridX, gridY, level: 1, health: stats.health });
                    }
                );
            }
        );
    });
});

// ==================== RESOURCE GENERATION ====================
app.post('/api/collect-resources', (req, res) => {
    const { playerId } = req.body;

    db.all(`SELECT * FROM buildings WHERE player_id = ? AND (building_type = 'gold_storage' OR building_type = 'elixir_storage')`, [playerId], (err, storages) => {
        if (err) return res.status(500).json({ error: 'Failed to collect resources' });

        // Calculate resources based on storages
        let goldGenerated = 0;
        let elixirGenerated = 0;

        storages.forEach(storage => {
            if (storage.building_type === 'gold_storage') {
                goldGenerated += 100 * storage.level;
            } else if (storage.building_type === 'elixir_storage') {
                elixirGenerated += 100 * storage.level;
            }
        });

        db.run(
            `UPDATE players SET gold = gold + ?, elixir = elixir + ? WHERE id = ?`,
            [goldGenerated, elixirGenerated, playerId],
            (err) => {
                if (err) return res.status(500).json({ error: 'Failed to collect resources' });
                res.json({ goldGenerated, elixirGenerated });
            }
        );
    });
});

// ==================== TROOP TRAINING ====================
app.post('/api/train-troop', (req, res) => {
    const { playerId, troopType } = req.body;

    // Troop costs and stats
    const troopStats = {
        'barbarian': { cost: 100, damage: 10, health: 20, speed: 2 },
        'archer': { cost: 150, damage: 8, health: 15, speed: 2.5 },
        'giant': { cost: 300, damage: 20, health: 50, speed: 1 },
        'goblin': { cost: 80, damage: 5, health: 10, speed: 3 },
        'wizard': { cost: 400, damage: 25, health: 30, speed: 1.5 }
    };

    const stats = troopStats[troopType];
    if (!stats) {
        return res.status(400).json({ error: 'Invalid troop type' });
    }

    db.get(`SELECT * FROM players WHERE id = ?`, [playerId], (err, player) => {
        if (err || !player) return res.status(404).json({ error: 'Player not found' });

        if (player.elixir < stats.cost) {
            return res.status(400).json({ error: 'Insufficient elixir' });
        }

        // Deduct cost
        db.run(
            `UPDATE players SET elixir = elixir - ? WHERE id = ?`,
            [stats.cost, playerId],
            (err) => {
                if (err) return res.status(500).json({ error: 'Failed to train troop' });

                // Add or update troop
                db.get(
                    `SELECT * FROM troops WHERE player_id = ? AND troop_type = ?`,
                    [playerId, troopType],
                    (err, existingTroop) => {
                        if (existingTroop) {
                            db.run(
                                `UPDATE troops SET quantity = quantity + 1 WHERE player_id = ? AND troop_type = ?`,
                                [playerId, troopType]
                            );
                        } else {
                            const troopId = uuidv4();
                            const now = Math.floor(Date.now() / 1000);
                            db.run(
                                `INSERT INTO troops (id, player_id, troop_type, level, quantity, created_at) VALUES (?, ?, ?, 1, 1, ?)`,
                                [troopId, playerId, troopType, now]
                            );
                        }

                        res.json({ troopType, quantity: existingTroop ? existingTroop.quantity + 1 : 1 });
                    }
                );
            }
        );
    });
});

// ==================== RAID SYSTEM ====================
app.get('/api/raid-targets', (req, res) => {
    db.all(`SELECT id, username, level, trophies FROM players LIMIT 10`, (err, players) => {
        if (err) return res.status(500).json({ error: 'Failed to fetch targets' });
        res.json({ targets: players || [] });
    });
});

app.post('/api/attack-base', (req, res) => {
    const { attackerId, defenderId, troops } = req.body;
    const raidId = uuidv4();
    const now = Math.floor(Date.now() / 1000);

    // Get defender's base
    db.all(`SELECT * FROM buildings WHERE player_id = ?`, [defenderId], (err, defenseBuildings) => {
        if (err) return res.status(500).json({ error: 'Failed to fetch base' });

        // Get defender's player data
        db.get(`SELECT * FROM players WHERE id = ?`, [defenderId], (err, defender) => {
            if (err || !defender) return res.status(404).json({ error: 'Defender not found' });

            // Simulate combat
            const combatResult = simulateCombat(troops, defenseBuildings);

            // Calculate loot
            const goldStolen = combatResult.success ? Math.floor(defender.gold * 0.3) : 0;
            const elixirStolen = combatResult.success ? Math.floor(defender.elixir * 0.3) : 0;
            const trophiesGained = combatResult.success ? 10 : -5;

            // Update attacker
            db.run(
                `UPDATE players SET gold = gold + ?, elixir = elixir + ?, trophies = trophies + ? WHERE id = ?`,
                [goldStolen, elixirStolen, trophiesGained, attackerId],
                (err) => {
                    if (err) return res.status(500).json({ error: 'Failed to update attacker' });

                    // Update defender
                    db.run(
                        `UPDATE players SET gold = MAX(0, gold - ?), elixir = MAX(0, elixir - ?), trophies = MAX(0, trophies + ?) WHERE id = ?`,
                        [goldStolen, elixirStolen, -5, defenderId],
                        (err) => {
                            if (err) return res.status(500).json({ error: 'Failed to update defender' });

                            // Record raid
                            db.run(
                                `INSERT INTO raids (id, attacker_id, defender_id, attacker_troops, result, gold_stolen, elixir_stolen, raid_time) 
                                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                                [raidId, attackerId, defenderId, JSON.stringify(troops), combatResult.success ? 'win' : 'loss', goldStolen, elixirStolen, now]
                            );

                            res.json({
                                success: combatResult.success,
                                goldStolen,
                                elixirStolen,
                                trophiesGained,
                                message: combatResult.success ? 'Victory! Base destroyed!' : 'Defeat! Base defended!'
                            });
                        }
                    );
                }
            );
        });
    });
});

// ==================== COMBAT SIMULATION ====================
function simulateCombat(attackingTroops, defenseBuildings) {
    // Simple combat simulation
    let attackPower = 0;
    let defensePower = 0;

    // Calculate attack power
    const troopStats = {
        'barbarian': 10,
        'archer': 8,
        'giant': 20,
        'goblin': 5,
        'wizard': 25
    };

    for (const [troopType, quantity] of Object.entries(attackingTroops)) {
        attackPower += (troopStats[troopType] || 0) * quantity;
    }

    // Calculate defense power
    defenseBuildings.forEach(building => {
        if (building.building_type === 'cannon') {
            defensePower += 15 * building.level;
        } else if (building.building_type === 'archer_tower') {
            defensePower += 12 * building.level;
        } else if (building.building_type === 'wall') {
            defensePower += 5 * building.level;
        }
    });

    // Determine winner (with some randomness)
    const randomFactor = Math.random() * 0.3 + 0.85; // 0.85 to 1.15
    const success = attackPower * randomFactor > defensePower;

    return { success };
}

// ==================== UPGRADE BUILDING ====================
app.post('/api/upgrade-building', (req, res) => {
    const { playerId, buildingId } = req.body;

    db.get(`SELECT * FROM buildings WHERE id = ? AND player_id = ?`, [buildingId, playerId], (err, building) => {
        if (err || !building) return res.status(404).json({ error: 'Building not found' });

        const upgradeCost = building.level * 500;

        db.get(`SELECT * FROM players WHERE id = ?`, [playerId], (err, player) => {
            if (err || !player) return res.status(404).json({ error: 'Player not found' });

            if (player.gold < upgradeCost) {
                return res.status(400).json({ error: 'Insufficient gold' });
            }

            db.run(
                `UPDATE players SET gold = gold - ? WHERE id = ?`,
                [upgradeCost, playerId],
                (err) => {
                    if (err) return res.status(500).json({ error: 'Upgrade failed' });

                    db.run(
                        `UPDATE buildings SET level = level + 1, health = health + 100 WHERE id = ?`,
                        [buildingId],
                        (err) => {
                            if (err) return res.status(500).json({ error: 'Failed to upgrade' });
                            res.json({ buildingId, newLevel: building.level + 1 });
                        }
                    );
                }
            );
        });
    });
});

// Initialize new player with starting buildings
function initializeNewPlayer(playerId) {
    const now = Math.floor(Date.now() / 1000);
    const startingBuildings = [
        { type: 'townhall', x: 4, y: 4 },
        { type: 'gold_storage', x: 2, y: 2 },
        { type: 'elixir_storage', x: 6, y: 2 },
        { type: 'barracks', x: 3, y: 6 },
        { type: 'cannon', x: 1, y: 1 },
        { type: 'archer_tower', x: 7, y: 1 }
    ];

    startingBuildings.forEach(building => {
        const buildingId = uuidv4();
        const stats = {
            'townhall': { health: 500 },
            'gold_storage': { health: 200 },
            'elixir_storage': { health: 200 },
            'barracks': { health: 200 },
            'cannon': { health: 100 },
            'archer_tower': { health: 150 }
        };

        db.run(
            `INSERT INTO buildings (id, player_id, building_type, level, grid_x, grid_y, health, created_at) 
             VALUES (?, ?, ?, 1, ?, ?, ?, ?)`,
            [buildingId, playerId, building.type, building.x, building.y, stats[building.type].health, now]
        );
    });
}

// Error handling
process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (error) => {
    console.error('Uncaught Exception:', error);
});

const server = app.listen(PORT, () => {
    console.log(`Cosmic Colony Clash server running on http://localhost:${PORT}`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('SIGTERM signal received: closing HTTP server');
    server.close(() => {
        console.log('HTTP server closed');
        db.close();
        process.exit(0);
    });
});

