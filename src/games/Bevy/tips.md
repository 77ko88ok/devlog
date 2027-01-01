# Bevyを扱う上でのこまごました留意事項

### プラグイン　([Bevy公式クイックスタート：プラグイン](https://bevy.dokyumento.jp/learn/quick-start/getting-started/plugins/))
- プラグインはAppを変更するコードのコレクション
- Bevyに貢献されず、別途リリースされたものは、サードパーティプラグイン
- Bevy公式サイトのAssetにあるものは、サードパーティ製のプラグイン
- DefaultPluginsでウィンドウが表示されるのは、ウィンドウインターフェースを定義する（ただし、ウィンドウの作成方法を実際に知っているわけではない）WindowPluginと、winitライブラリを使用してOSのネイティブウィンドウAPIを使用してウィンドウを作成する[WinitPlugin]があるため。

---

### wslでBevyがgpuを使用しない
> [!TIP]
> -> windows環境での開発がbetter   
> -> 以下の解決策があった。しかし、vulkanやmesaなどの中継が複数あって、パフォーマンスやメモリなどにデメリットが生じる (wsl GPU renderer [^1])
> ~~~rust
>            .set(RenderPlugin {
>                render_creation: RenderCreation::Automatic(Box::new(
>                    WgpuSettings {
>                        instance_flags: InstanceFlags::ALLOW_UNDERLYING_NONCOMPLIANT_ADAPTER,
>                        ..default()
>                    },
>                )),
>                ..default()
>            }),
> ~~~
> [^1]: https://github.com/bevyengine/bevy/discussions/22851

---

### dual MIT/Apache-2.0 license
- [Relicense Bevy under dual MIT/Apache-2.0](https://github.com/bevyengine/bevy/issues/2373)
- Apache-2.0はNOTICEファイルがあれば、その参照か保持が必要[^2]
> [^2]:https://qiita.com/byoo-myoo/items/7844ef2282e29dd194f6
- Apache-2.0は特許トロールからの防御がある程度確保される

---

### Bevyのクレート
- 含めるクレートはできるだけ小さくする
- [Bevyのクレート](https://github.com/bevyengine/bevy/blob/main/docs/cargo_features.md)からできるだけ小さいものだけを選ぶ

---

### リソース
- init_resourceで初期化
- insert_resourceで追加・上書きできる
- init_resource, insert_resourceはAppインスタンスが立ち上がったときに読み込まれるので、記述の順番通りでない。これはそれを気にしなくてよいし、気にする必要があるならそれぞれを明確に分ける必要がある。

---

### コンソール対応
- [Nintendo Switch 対応crate](https://docs.rs/switchbrew_bevy/latest/switchbrew_bevy/)

### コンパイル高速化
- 最適化をオフにする
    - 実際の動作確認の際には最適化を上げる 
- debug table only
- cranlift
    - craneliftとbevyのdynamic linkingが併用できないようだ
    - 併用できる方法があるようだが難しそう [Bevy dynamic-linking makes the program crash](https://github.com/rust-lang/rustc_codegen_cranelift/issues/1530#issuecomment-2758876329) ※まだopen issueで、読める限り解決していなさそう 
    - craneliftとbevy_eguiあるいはbevy_inspector_eguiが共存できない
        - これはやはりできなかった 
    - 初回は時間かかるが、依存クレートはLLVMでコンパイルし、自分のクレートだけcraneliftにしてみることも考えたので試してみる
        - やはりできなかった  
    - あるいは別のコード生成高速化を探る
        - ないようだ  
- dynamic_linking
    - bevy_eguiあるいはbevy_inspector_eguiと共存できない
        - [公式セットアップガイド](https://bevy.org/learn/quick-start/getting-started/setup/)によると、最適化0だと"too many exported symbols"でエラーになるらしい
        - 実際に最適化を1以上にしたら動いた
    - craneliftとも併用できたようにみえたが、やっぱりできなかった


### bevy cli
- bevyのりんたー
- [bevy cli](https://github.com/TheBevyFlock/bevy_cli)
- エラーが起こりやすくて使わなくなった

### vscode 便利拡張機能
- bevy-inspector-egui
    - 下のVSCode拡張機能を使うと不要になりそう
    - と思っていたが、実際にそれらを使ってみたら、そうでもなかった
    - しかし、eguiを入れているとcraneliftがコンパイルできなかったかもしれない
    - 公式例depth to textureでは、なぜか表示されなかった（原因調査中）
    - しばらくECSのデバッグをしないので、なしでいこう
- bevy-lens
    - ローカルに保存されているクレートがすべてピックアップされて、見づらかった
    - 一つのプロジェクトをデバッグするにはべんりかもしれない
    - フローチャートは便利
    - 今はいらないかもしれない
- bevy-inspector
    - リモートホスト接続が簡便に試せる
    - EntityがRaw IDなのか、どれを編集すればよいかぱっと見で分かりづらくて使いづらいか？
    - bevy-inspector-eguiと併用できるので、両方試してもいいかも
    - しかし、bevy-inspector vscode拡張機能は、bevy appの画面が背後に隠れてしまうので、調整しづらい
    - エンティティを見つけるのも難しい。見つけても、なぜか編集できなかった
- bevy-diagnostics-explorer
    - 入れてセットアップしたが、動作しなかった。3年ほどメンテナンスされていないようなので、断念した。
    - 概要欄からみる機能は便利そうなので、まねて実装してもよいかもしれない
    - そもそもbevyにdiagnosticがあるので、それを活用すればよい？
- bevy scene notation (BSN)拡張機能
    - まだBSNを使っていないので評価できず 
- 検討中：アプリウィンドウをvscodeのタブで開く
    - 別枠で検討

### トレース
- [Bevy公式トレーシング](https://github.com/bevyengine/bevy/blob/main/docs/profiling.md)
- [Bevy公式レンダリング診断プラグイン](https://docs.rs/bevy/latest/bevy/render/diagnostic/struct.RenderDiagnosticsPlugin.html)
- [Tracy](https://github.com/bevyengine/bevy/blob/main/docs/profiling.md#tracy-profiler)
    - 手順通りにできたが、プロファイラー用のtrace-profiler.exeを保持しておかなかきゃいけないのが面倒なのと、あまりぱっと見でわかりにくかった
    - リアルタイムで負荷量とか、どこがボトルネックかを調べるのにはよさそう
    - craneliftでのコンパイルはエラーになる
- [trace-chrome](https://github.com/bevyengine/bevy/blob/main/docs/profiling.md#chrome-tracing-format) 
    - こちらも手順通りにできて、生成されたjsonをwebページで読み込むだけなので簡便
    - 操作が難しく、ぱっと見でわかりにくかったが、wasdで操作することを知って、やってみたら、見やすかった
    - リアルタイムではないが、一通り記録できるし、別ツールを立ち上げておかなくてもよいので、Tracyと使い分けができてくるかもしれない
    - `cargo run --profile=debug --features bevy/trace_chrome`
    - jsonを[https://ui.perfetto.dev](https://ui.perfetto.dev)にロード
    - craneliftでのコンパイルはやはりエラーになるので、--releaseが必要
    - ファイルが7Gbとかになるので、.gitignoreにtrace-*.jsonの記載が必要
- [FlameGraph](https://github.com/bevyengine/bevy/blob/main/docs/profiling.md#perf-flame-graph)
    - ぱっと見、見やすそうに思ったが、Dtraceがないとか管理者権限がないとかでうまくいかず、断念
    - Error: could not find dtrace and could not profile using blondie: NotAnAdmin
    - しかも、CPU上のスタックしか見られないみたいなので、GPUレンダリングも合わせると、上の二つに軍配が上がる

### Call Graph
- Cargo, RustのCall Graphクレートあるいはvscode拡張機能がいくつかあったが、Bevyのスケジュールまでは追えないようだった
- [bevy_mod_debugdump](https://crates.io/crates/bevy_mod_debugdump)が公式ツールのようだ
    - cliを使ってdotを生成し、graphvizでsvg/png化する
    - crato.ioやgithub/READMEとは記述が変わっているが、`cargo run -- dump-schedule <schedule> -o <filename>`で出力できる
    - dotファイルを出力し、`dot -Tsvg <dot filename> > <svg filename>`でsvgに出力できる
    - render_graph_dotは実装されているが、公開が取り消されている
    - render_graphが公開されていないのはbevy 0.20の変更に合わせたものかもしれない
    - issueがopenで残っていて、未解決のようだ。ヒントは残されているので、自己調整を頑張ってみてもよいかもしれない
- [bevy_debug_view](https://github.com/tbillington/bevy_debug_view)が開発されている
    - Bevy 0.19対応で、0.20ではAPIが変わったのか（調査中）、素のままではエラーになった
    - 検出できるグラフもECSのスケジュールに限るようなので、レンダリングフローの可視化はできなさそうであった
- レンダリングは実質gpu処理なので、RenderDocを試してみる
