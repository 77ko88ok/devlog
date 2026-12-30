# Robloxでのゲーム開発を学ぶ

## TODO
### 開発環境の構築
- AIエージェントを使う方法として二つ
    - １つは、Roblox StudioのAIエージェント機能にOpenCodeを加え、Roblox Studioで作業する
    - もう一つは、Roblox StudioのMCPサーバーを立ち上げて、それをOpenCodeで呼び出してOpenCode(VSCode)で作業する
    - おそらく、前者のほうがモデリングを含めて作業しやすそうな印象であり、そちらを試してみる
        - 前者はないっぽい？海外でbuildモードなるものが実装されているが、日本はまだのようだ
        - 後者は公式の案内があるので試してみる  
- 複数のPCで作業を同期する方法も２つ
    - １つは、Roblox Studioそのものの機能で、Roblox CloudあるいはRoblox Teamを使う
    - もう一つは、すべてGitに保存する
    - 両方しても損はないので、両方試す

## PROGRESS
### Roblox Studio
- OpenCodeとの連携
ほぼ3D構築ツールか

### Luau
Rustなどの外部APIを読み込むことはできないようだ。Luauのみで完結できるようにする。外部サーバーと通信は可能なので、Rust製サーバーとのhttp通信でjsonを介して連携はできるようだが、外部クラウドサービスが必要。
AIフレンドリー。積極的に利用したい。
