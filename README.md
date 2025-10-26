# Cosmic Colony Clash - Strategy Tower Defense Game

A free-to-play strategy tower defense game inspired by Clash of Clans, built with Node.js and SQLite.

## Features

- **Grid-Based Base Building** - Place defensive and resource buildings strategically on an 8x8 grid
- **Resource Management** - Collect gold and elixir to build and upgrade structures
- **Troop Training** - Train 5 different unit types (Barbarian, Archer, Giant, Goblin, Wizard)
- **Multiplayer Raids** - Attack other players' bases and steal their resources
- **Real Combat System** - Troops fight defenses with damage calculations and success rates
- **Player Progression** - Upgrade buildings and troops to increase power
- **Leaderboards** - Compete for trophies and rankings

## Tech Stack

- **Backend:** Node.js + Express.js
- **Database:** SQLite
- **Frontend:** Vanilla JavaScript + HTML5 + CSS3
- **Deployment:** Railway.app

## Installation

### Local Development

```bash
# Install dependencies
npm install

# Start the server
node server.js
```

The game will be available at `http://localhost:3000`

### Deployment to Railway

1. Create a free account at [Railway.app](https://railway.app)
2. Connect your GitHub repository
3. Railway will automatically detect the Node.js project and deploy it
4. Your game will be live on a permanent URL

## Game Mechanics

### Buildings
- **Cannon** (500 gold) - Offensive defense tower
- **Archer Tower** (800 gold) - Long-range defense
- **Wall** (100 gold) - Slows enemy troops
- **Gold Storage** (1000 gold) - Generates gold resources
- **Barracks** (2000 gold) - Trains troops

### Troops
- **Barbarian** (100 elixir) - Fast melee attacker
- **Archer** (150 elixir) - Ranged damage dealer
- **Giant** (300 elixir) - High health, slow
- **Goblin** (80 elixir) - Fast, low damage
- **Wizard** (400 elixir) - Highest damage output

### Gameplay Loop

1. **Collect Resources** - Harvest gold and elixir from your storages
2. **Build & Upgrade** - Construct buildings to defend your base and generate resources
3. **Train Troops** - Spend elixir to train different unit types
4. **Raid Enemies** - Attack other players' bases with your troops
5. **Defend** - Strategically place buildings to defend against raids
6. **Progress** - Upgrade buildings and troops to become stronger

## API Endpoints

### Authentication
- `POST /api/auth/register` - Create new account
- `POST /api/auth/login` - Login to existing account

### Game State
- `GET /api/game-state/:playerId` - Get player's base and troops

### Buildings
- `POST /api/place-building` - Place a building on the grid
- `POST /api/upgrade-building` - Upgrade an existing building

### Resources
- `POST /api/collect-resources` - Collect gold and elixir

### Troops
- `POST /api/train-troop` - Train a new troop unit

### Raids
- `GET /api/raid-targets` - Get list of players to raid
- `POST /api/attack-base` - Attack another player's base

## Project Structure

```
cosmic_colony_clash_game/
├── server.js              # Main server file with API endpoints
├── public/
│   └── index.html         # Game client (HTML + CSS + JavaScript)
├── package.json           # Node.js dependencies
├── Procfile              # Railway deployment configuration
├── .gitignore            # Git ignore rules
└── README.md             # This file
```

## Starting Resources

New players start with:
- 5,000 Gold
- 5,000 Elixir
- 100 Gems
- Level 1 Colony
- 6 Starting Buildings

## Future Enhancements

- [ ] Guilds and alliances
- [ ] Clan wars
- [ ] More building types
- [ ] Hero units
- [ ] Spells and magic
- [ ] Seasonal events
- [ ] Battle pass system
- [ ] Cosmetics and skins
- [ ] Mobile app (iOS/Android)
- [ ] Real-time multiplayer battles

## License

MIT

## Support

For issues or suggestions, please open an issue on GitHub or contact the development team.

---

**Built with ❤️ for strategy game enthusiasts**

