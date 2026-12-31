# local LLMを用いた試行錯誤の記録

## サーバー
### Ollama
- API呼び出しやすさでOllamaに落ち着いた
- OpenCodeを使うようになったので、チャットもそちらで管理することにしたら、不便ではなくなった

### LM Studio
- UIがあってよい。チャットもそのままできる。
- サーバー立てとAPI呼び出しの再現性が不安定だったので、使用しなくなった

## エージェントアプリと周辺機能

### OpenCode
- V1, V2があり、設定ファイルのjsonに互換性がない
- 2025年の情報はv1が主体で、現在はあまり参考にならない。AIの情報も同等なので、逐次的にドキュメントを参照する必要がある。
- 基本的にコーディングエージェントなので画像生成はできないが、プラグインや各種MCP・API（OpenAIやGoogleなど）を使うと画像生成できるらしい
- 注意！！Shellコマンドはextarnal_directoryでは制御できず、デフォルトでホームディレクトリから他のディレクトリまでアクセス・読み込み・書き込みできてしまう。
> shell は、ホストユーザーが持つファイルシステム、プロセス、ネットワークの権限で実行されます。コマンド文字列からディレクトリを推定しますが、すべて検出できるとは限りません。危険なコマンドをすべて検出しようとするパターンではなく、必要なコマンドだけを許可するリストを使ってください。
> (中略)
> デフォルトでは external_directory に対して承認を求めるルールがないため、Location とワークツリーの外でも確認なしで読み取りや編集が行われます。ディレクトリの例のように、external_directory に ask または deny のルールを追加すれば、外部アクセス時に承認を求めるか、外部アクセス自体を拒否できます。後から追加されるグローバルルールとエージェントルールは、これらのデフォルトを上書きします。
> [Opencode|権限](https://opencode.ai/ja/docs/permissions/#directories)
- というわけで以下のように設定
- resourceに設定できるものは、パス、コマンド、URL、クエリ、スキル ID、エージェント ID などだが、actionの引数としてのresouceは限られる
- 例えば、resourceをパスを設定するにはactionにexternal_directoryが必要で、actionがshellならresourceはパスではなくコマンド
- ちなみに、相談したのは、ZDRを規約としているopencodeのDeepSeek 4.1 Flash 1214で、読み込める状態でも出力せずに注意喚起のみを行って、さらに読み込みできてしまうコマンドとその対策も提案してくれた。とても誠実なAIと感じた。
```json
  "permissions": [
    // 既定は拒否（先に書く）
    { "action": "external_directory", "resource": "*", "effect": "deny" },
    { "action": "shell", "resource": "*", "effect": "deny" },    
    // opencode.jsonの編集権限を削除
    { "action": "edit", "resource": "*opencode.json",  "effect": "deny" },
    { "action": "edit", "resource": "*opencode.jsonc", "effect": "deny" },

    // ツールでアクセスさせたい外部ディレクトリ（後に書く）
    { "action": "external_directory", "resource": "~/.cargo/*", "effect": "allow" },
    { "action": "external_directory", "resource": "~/.rustup/*", "effect": "allow" },
    // 外部ディレクトリの編集権限は削除
    { "action": "edit", "resource": "~/.cargo/*", "effect": "deny" },
    { "action": "edit", "resource": "~/.rustup/*", "effect": "deny" },

    // 実行OKのshell
    { "action": "shell", "resource": "cargo check", "effect": "allow" },

    // websearch
    { "action": "websearch","resource": "*", "effect": "allow"},
  ],
```

### MCP, Plugins
- context-mode: コンテクスト長の節約効果はあまり実感できなかった。それよりもサブエージェントに切り替えるほうが確実そう
- claude-mem: 同じ作業を試行錯誤していると、その記録も残ってしまって、逆にその確認作業で時間とコンテクストをたくさん使用することになった。削除した
- Agent-Memory: セッション間の情報は共有して、はじめましてからスタートするのを避ける。マークダウンで何が記録されているか確認しやすいのもよい。しばらく使用してみる。->うまく動作せず、削除した。
- context7: APIの公式ドキュメントを検索するプラグイン。プロンプトが長く、その都度web検索するのは効率がよくない。ほとんどrustを使っているので、rustdocかdocs-mdでドキュメントをローカル保存し、それを参照することにした。


## models
### Gemini API
- [利用規約](https://aistudio.google.com/docs/terms?hl=ja)
    - フリープランでは学習に用いられる 
- [料金表と利用範囲と学習使用範囲](https://aistudio.google.com/docs/pricing?hl=ja)

### Gemma-4
- Gemma-4-12b-qat
    - MTPを用いるとより高速
- Gemma-4-e4b-qat
    - 同じくMTPがある 

### DeepSeek 
- ZDR
- 比較的頻繁にフリー提供される
- 少なくともOpenCodeではテレンメトリが保存されないので、これでよいのでは？

### Nemotron
- フリーでは学習に用いられる
- 機密情報を送信しないように

## 他アプリ
### 2D/3Dモデル・画像生成
- Blenderには公式MCPがあって、それをOpenCodeで呼び出すことでAIエージェントを使用できる
- SolidCraftにも公式MCPがあって、それをOpenCodeで呼び出してAIエージェントを使用できる
- SolidCraftはCADで、Blenderはモデリングソフトウェア。CADで設計し、Blenderでビジュアライズがよいかもしれない。
- 通常の画像生成モデルはオープンモデルでも商用利用が限定されるライセンスが多いので、その都度確認が必要。

### Sounds
- [audio-studio-mcp](https://github.com/kanaworksai-hue/audio-studio-mcp/blob/main/README.ja.md)がよさそう
- [opencode-audio](https://www.opendock.net/ja/plugins/opencode-audio) SUNOらしい
- できれば楽譜から生成したい
    - 1のほうが構築工程としては楽で、楽譜に直接書き込んで変更できるのが魅力的。MuseScoreのほうが音質がよさそうなので、悩ましい。1で編集して2で（あるいはMuseScoreだけで）出力するのが良いかもしれない。
    1. [Ossia](https://github.com/micooz/ossia)
    2. [MuseScore](https://musescore.org/ja) + [mcp-score](https://github.com/tskovlund/mcp-score)

### ゲーム開発AI
- AI GAME DEVではOpenCodeにつなぐ方法がまだわからない。
- UnityやUE, Godotにはそれぞれに対応するツールや拡張機能が用意されているようだが、Bevyにはなさそう。
- Bevyのアプリ画面もIDE内で表示されるのかと期待したが、表示されなかったので、結局VSCodeにOpenCodeを入れて、LLMをエージェントにしてコーディングするのとほぼ同じ体験だった。
- でもなぜかわくわくした。プロンプトがゲーム開発用にすでに入力されているかもしれない。最小のプロンプトで実装された。この実装からヒントを得るのもよいかもしれない。
- AI GAME DEVには、リモートコネクション機能があるのは魅力的。
- 

