# dicelogin

The command line for [DiceLogin](https://dicelogin.com): manage profiles, proxies, groups and runs from a terminal or a script, and open profiles on this computer or on another one.

Not on npm yet. From this folder: `npm install -g .`

```bash
dicelogin login                      # paste an API key from Account → API and webhooks
dicelogin profiles
dicelogin profiles create --name "Shop 1" --os mac --proxy socks5://user:pass@203.0.113.10:1080
dicelogin profiles start '#1' --local
```

Run `dicelogin help` for every command. Full guide: https://dicelogin.com/docs/cli

Needs Node.js 18 or newer. No other dependencies.
