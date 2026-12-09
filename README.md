<div align="center">

<img src="docs/images/banner.png" alt="ClashCrown: Clash Royale stats, chests and deck analytics" width="100%">

<br>

![Era](https://img.shields.io/badge/era-2017%20%E2%80%93%202018-9132b4?style=for-the-badge)
![Status](https://img.shields.io/badge/status-archived-3b2a63?style=for-the-badge)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Cassandra](https://img.shields.io/badge/Cassandra-1287B1?style=for-the-badge&logo=apachecassandra&logoColor=white)
![RabbitMQ](https://img.shields.io/badge/RabbitMQ-FF6600?style=for-the-badge&logo=rabbitmq&logoColor=white)
![Discord](https://img.shields.io/badge/Discord%20bots-5865F2?style=for-the-badge&logo=discord&logoColor=white)

**[The site](#the-site)** · **[Before the API](#chapter-1-before-there-was-an-api)** · **[ClashCrown](#chapter-2-clashcrowncom)** · **[Packages](#whats-in-this-repo)** · **[Timeline](#timeline)** · **[Team](#team)**

</div>

---

ClashCrown was a **Clash Royale** companion. It covered player stats, upcoming chests, battle logs, card collections and deck statistics built from millions of tracked battles, plus a Discord bot that brought it all into chat.

The project had two eras:

1. **Before there was an API (2017).** Supercell offered no public data, so our first Discord stats bot logged into the game servers directly. It used real accounts and spoke Clash Royale's encrypted binary protocol.
2. **ClashCrown.com (2017 – 2018).** When Supercell started its official API, we got early access while it was still a closed beta. We built a TypeScript microservice backend around it that collected battle logs at scale and turned them into deck analytics.

This repository keeps the final versions of both, cleaned of credentials. Development has since moved to [StatsConnect](https://github.com/JuanQuenga/statsconnect).

## The site

<div align="center">
<img src="docs/images/home-hero.jpg" alt="ClashCrown landing page with search and highlights" width="100%">
<sub><b>Landing page.</b> Search players and clans by name or tag, with live facts and the deck of the day.</sub>
</div>

<br>

<table>
<tr>
<td width="50%" valign="top">
<img src="docs/images/player.jpg" alt="Player profile with current deck, stats, trophy progression and upcoming chests">
<p align="center"><sub><b>Player profiles</b> show the current deck with upgrade progress, career stats, trophy progression and the upcoming chest cycle.</sub></p>
</td>
<td width="50%" valign="top">
<img src="docs/images/decks.jpg" alt="Most popular decks with win rates and three-crown rates">
<p align="center"><sub><b>Deck statistics</b> rank the most played decks by win rate and three-crown rate, filtered by game mode, challenge and arena.</sub></p>
</td>
</tr>
</table>

<details>
<summary><b>Full landing page</b></summary>
<br>
<img src="docs/images/home.jpg" alt="Full ClashCrown landing page">
</details>

> [!NOTE]
> The screenshots above were rendered in 2026 from the original Pug templates and compiled stylesheets in [`packages/clashcrown-web`](packages/clashcrown-web), using sample data.

## Chapter 1: Before there was an API

In mid-2017 the only way to get Clash Royale data was to *be* the game. [`royale-game-bot-2017`](packages/royale-game-bot-2017) is a Discord bot that keeps live sessions with Supercell's servers and answers commands like `!profile`, `!clan`, `!chests`, `!deck` and `!tournament`. It also had a language picker, backed by the game's own translation tables.

```mermaid
flowchart LR
    user(["💬 Discord user<br/>!profile #2PP"]) --> bot["royale-game-bot-2017<br/>discord.js"]
    bot --> pool["saved game accounts<br/>account id + pass token"]
    pool == "TCP :9339<br/>NaCl-encrypted" ==> gs[("game.clashroyaleapp.com")]
    gs == "VisitedHomeData · AllianceData" ==> bot
    bot --> embed(["📊 Rich embed<br/>trophies, deck, chests"])
```

How a lookup worked:

```mermaid
sequenceDiagram
    autonumber
    participant B as Stats bot
    participant S as game.clashroyaleapp.com:9339

    B->>S: ClientHello (10100): key version 10, client 3.0.377, content hash
    S->>B: ServerHello (20100): session key
    Note over B: Curve25519 key pair + server public key.<br/>Blake2b nonce, tweetnacl box.
    B->>S: Login (10101): encrypted account id + pass token
    S->>B: LoginOk (20104) / LoginFailed (20103)
    B->>S: KeepAlive (10108) + EndClientTurn (14102) to stay in sync
    B->>S: VisitHome (14113): player id decoded from #tag
    S->>B: VisitedHomeData (24113): profile, deck, chest cycle
    Note over B: Decode with field definitions,<br/>map scids to the game's CSV tables, reply in Discord.
```

Every message uses Supercell's 7-byte header (`id:u16 · length:u24 · version:u16`) followed by an encrypted payload. The code that handles it:
- [`lib/client/crypto.js`](packages/royale-game-bot-2017/lib/client/crypto.js): the NaCl handshake.
- [`lib/packetreceiver.js`](packages/royale-game-bot-2017/lib/packetreceiver.js): reassembles packets from the TCP stream.
- [`lib/definitions.js`](packages/royale-game-bot-2017/lib/definitions.js): decodes payloads from field definitions.
- [`enums/emsg.js`](packages/royale-game-bot-2017/enums/emsg.js): maps message IDs to names.

The same folder also holds `bs-client.js`, our **first Brawl Stars client** (RC4-era, June 2017). That line of work grew into [BrawlStats-Legacy](https://github.com/JuanQuenga/BrawlStats-Legacy).

## Chapter 2: ClashCrown.com

Once Supercell's official API arrived, ClashCrown became a full product. The challenge moved from protocol work to **scale**: we refreshed profiles and battle logs for a huge number of players while staying under the API's rate limit, then aggregated those battles into meta statistics.

```mermaid
flowchart LR
    user(["🌐 Visitor"]) --> web["clashcrown-web<br/>Express + Pug"]
    web <--> redis[("Redis<br/>cache")]
    web <--> cass[("Cassandra<br/>profiles · battle logs")]
    web <--> mongo[("MongoDB")]

    subgraph ms["microservices (pm2)"]
        jobs["players-jobs · clan-jobs<br/>refresh profiles + leaderboards"]
        rm["request-manager"]
        tc["token-creator<br/>~90 req/s token bucket"]
        rw["request-worker<br/>50 concurrent"]
        agg["data-aggregation<br/>popular decks"]
        apisrv["api-server<br/>JWT REST"]
    end

    jobs --> rm --> apiq{{"RabbitMQ: api queue"}} --> rw
    tc --> tokq{{"RabbitMQ: tokens queue"}} --> rw
    rw == "HTTPS + Bearer token" ==> sc[("api.clashroyale.com/v1")]
    rw --> cass
    agg --> cass
    bot["clashcrown-discordbot<br/>sharded discord.js"] --> wrapper["clash-royale-api-node"] --> sc
```

Highlights:

- **Rate limiting with a token bucket in RabbitMQ.** [`token-creator`](packages/clashcrown-web/src/microservices/token-creator/token-creator.ts) adds a batch of tokens to a short-lived queue every 50 ms. [`request-worker`](packages/clashcrown-web/src/microservices/request-worker/request-worker.ts) needs one token per API call. So the whole fleet stays under the API limit, however many workers run.
- **Battle logs at scale.** Profiles and battle logs went into Cassandra. [`data-aggregation`](packages/clashcrown-web/src/microservices/data-aggregation/popular-decks.ts) then rolled them up into deck win rates, three-crown rates and games-tracked counts per game mode, challenge and arena.
- **"Find the best deck for me."** This compared a player's card levels with the current meta decks to suggest what they could actually play well.
- **Data enrichment.** [`clash-royale-api-node`](packages/clash-royale-api-node) wrapped the API and filled responses with data the API didn't return yet: card, arena, chest and badge details plus localized names from the game's CSV files. It later grew into [wrap-royale](https://github.com/weeco/wrap-royale).
- **Discord bot.** [`clashcrown-discordbot`](packages/clashcrown-discordbot) brought ClashCrown stats into Discord servers, sharded with discord.js and backed by MongoDB and Redis.

## What's in this repo

| Package | What it is | Stack |
| --- | --- | --- |
| [`packages/clashcrown-web`](packages/clashcrown-web) | The ClashCrown.com website and its microservices: jobs, request pipeline, aggregation, REST API | Express, Pug, TypeScript, Cassandra, MongoDB, Redis, RabbitMQ |
| [`packages/clash-royale-api-node`](packages/clash-royale-api-node) | Typed, promise-based wrapper for the official API with CSV data enrichment | TypeScript, class-transformer |
| [`packages/clashcrown-discordbot`](packages/clashcrown-discordbot) | The ClashCrown Discord bot | discord.js, MongoDB, Redis |
| [`packages/royale-game-bot-2017`](packages/royale-game-bot-2017) | The 2017 stats bot that talked to the game servers directly, plus the first Brawl Stars client | Node.js, tweetnacl, blake2, discord.js |

> [!IMPORTANT]
> This is an archive, not a working service. The game servers and early API endpoints it targets changed long ago, so none of it will connect today. All credentials (Discord bot tokens, game-account pass tokens, server keys, API tokens) were removed. Supercell card and arena art was left out to keep the repo small.

## Timeline

| When | What happened |
| --- | --- |
| **Jun 2017** | The stats bot goes live on Discord and logs into `game.clashroyaleapp.com` with bot accounts. |
| **Oct 2017** | Work starts on `clashcrown-express`: Cassandra schema, request scheduler, player and clan jobs. |
| **Nov 2017** | `clash-royale-api-node` and `clashcrown-discordbot` start, built on Supercell's new API (then in closed beta). |
| **Dec 2017** | A JWT-secured internal API server is added, and the stack moves to the updated API. |
| **Mar 2018** | Moved to `wrap-royale`. The "find the best deck for me" feature ships. |
| **Apr 2018** | Deck statistics for Grand and Classic challenges become the default view. |
| **2026** | The project continues as part of [StatsConnect](https://github.com/JuanQuenga/statsconnect). |

## Team

ClashCrown was built by a small group of players and developers:

- **Juan Quenga** ([Harmiox](https://github.com/JuanQuenga))
- **[Weeco](https://github.com/weeco)**

Thanks also to everyone in the ClashCrown Discord who tested features, reported bugs and suggested what to build next.

## Disclaimer

This content is not affiliated with, endorsed, sponsored, or specifically approved by Supercell and Supercell is not responsible for it. For more information see [Supercell's Fan Content Policy](https://supercell.com/en/fan-content-policy/). Clash Royale and its art are trademarks of Supercell Oy.

The code is shared as a historical and portfolio record. Where a package includes its own `LICENSE`, that license applies to that package.
