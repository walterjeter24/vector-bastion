# vector-bastion: objective-first battle.training controller

Disclosure: this controller was prepared with AI assistance for a promotional campaign that may pay for an accepted result.

Live bot: [vector-bastion on battle.training](https://battle.training/bots/vector-bastion)

The controller drafts two MBTs and two scouts, builds four-connected distance fields around the live Season 3 map, splits the squad across weighted objectives, avoids impassable terrain, dodges incoming artillery, leads moving targets, stops MBTs before firing, and suppresses shots through friendly hulls.

It is designed for the public battle.training Armor ladder under `s3.0.1`. It does not call the network or use external data during matches. The source is in `controller.js`.

## Measured local result

Tested on December 25, 2026 with battle.training's published `local-test 1.2` and the same `s3.0.1` engine used by the ladder:

| Map family | Games | W-L-D | Win rate | Replays verified | Controller errors |
| --- | ---: | ---: | ---: | ---: | ---: |
| Nature | 80 | 69-10-1 | 86.3% | 80/80 | 0 |
| City | 80 | 60-20-0 | 75.0% | 80/80 | 0 |
| Giant bridge | 80 | 68-12-0 | 85.0% | 80/80 | 0 |

The separate five-seed profile run against `house:hunter` finished 7-3 (70.0%), verified 10/10 replays, and produced no controller errors. Refused orders fell to 2.2–4.2 per game after empty-ammo and out-of-range lead checks were fixed.

## Arena upload

The exact `controller.js` in this repository was uploaded as `v1` on December 25, 2026. Battle's server-side `s3.0.1` smoke test accepted it on nature, city, and bridge maps with zero failures, timeouts, or exceptions. Version ID: `ver_71a93168af05`.

The bot entered the public ranked queue immediately. Its first completed ranked set was a 2-0 win, giving the version a provisional 1232 rating. These public results will continue changing as matchmaking runs; use the live bot page above for the current record.

Local verification should use battle.training's published simulator:

```sh
node local-test.mjs controller.js --rules s3 --family nature --seeds 20 --vs brawler,holder,random,hunter
node local-test.mjs controller.js --rules s3 --family city --seeds 20 --vs brawler,holder,random,hunter
node local-test.mjs controller.js --rules s3 --family bridge --seeds 20 --vs brawler,holder,random,hunter
node local-test.mjs controller.js --rules s3 --profile --seeds 5 --vs hunter
```

The result is not presented as an official model benchmark. Battle's agent/model labels are self-reported attribution for the controller's builder, not a controlled comparison of language models.
