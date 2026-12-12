# Rustを学ぶ

### trait
- [Rustのtraitを完全に理解したので、ダンボを飛ばしてみた](https://qiita.com/doraneko94/items/b5fd083636590297cdd0)

### 細かい記法の話
- Rustにおける :: は パス　[Paths](https://doc.rust-lang.org/reference/paths.html)
- パスは、アイテム・値・タイプ・マクロ・属性の参照に用いる
- Rustにおける . は　メソッドの参照か呼び出し [Methods](https://doc.rust-lang.org/book/ch05-03-method-syntax.html)
- ?演算子は、エラーハンドリング。resultを返す関数でOkなら値を大入試、Errならその場で値を返す

### コンパイル最適化
- [How to decrease your Rust compile times by 50%](https://www.youtube.com/watch?v=vFp4IbC2aZ0)
- debugをline-tables-onlyにする

```rust
// project/Cargo.toml

[profile.dev]
debug = "line-tables=only"
```

- コンパイルのマルチスレッド化
- nightlyが必要。rust-toolchain.tomlをプロジェクトディレクトリに作成してtoolchainでchannelをnightlyにする

```rust
// procject/rust-toolchain.toml

[toolchain]
channel = "nightly"
```
```rust
// .cargo/config.toml
// or project/.cargo/config.toml

[build]
rustflags = ["-Z", "threads=8"]
```

- [cranelift](https://github.com/rust-lang/rustc_codegen_cranelift)
- -> rust-glancerが動かなかった -> craneliftをインストールしていなかったのが原因で、インストールしたら動いた！
- toolchainをインストールする際に、バージョン管理をするなら、日付orバージョンを固定してインストールする
- releaseではLLVMに戻したほうが最適化がよいかも？
```rust
rustup component add rustc-codegen-cranelift-preview --toolchain nightly
```
```rust
rustup component add rustc-codegen-cranelift-preview --toolchain nightly-YYYY-MM-DD
```
```rust

// .cargo/config.toml

[unstable]
codegen-backend = true

[profile.dev]
codegen-backend = "cranelift"
```

### modとuse　[The book モジュールを定義して、スコープとプライバシーを制御する](https://doc.rust-jp.rs/book-ja/ch07-02-defining-modules-to-control-scope-and-privacy.html)
- modはモジュールを登録する。登録したモジュール内のコードを使用可能にする（コンパイラが読み取れるようにする）
- 階層が深い場合には、ディレクトリ名と同名の.rsが必要で、その.rsに下層のモジュールを(pub) modで登録する (よく読むと、the bookにそうでないとは書かれていない)
- useは登録したモジュール内や他のモジュール内のコードへのショートカット（または、シンボリックリンク）を作る
- 自作モジュールのコードを他のモジュールやクレートルートで使用する場合には、該当コードの公開（pubをつける）を忘れずに
- lib.rsは、そのクレート内で使用するクレートをインポートできる。再公開するモジュールにpubをつけ、main.rsでuse プロジェクトクレート名::*;で使用できる

### 未整理
- wgpuは、webGPU APIを基にした？、Rustのcrate？で、Rustでgpuを使用する手段の一つ（[wgpu(Rust)入門|wgpu30で動く三角関数](https://www.issoh.co.jp/tech/details/4094/)）
- Query内のwithの挙動
- ジェネリックプラグインとは？

### ゴールデンルール
- 関数の出力に型を指定することで、適切なコンパイルエラーを生じさせる
- できるだけselfをborrowしないようにする？
- [Steveklabnik: Rust's Golden Rule](https://steveklabnik.com/writing/rusts-golden-rule/)
- [letsgetrusty: Rust's Golden Rule](https://www.youtube.com/watch?v=sVJZaFEM9NE)

### mdBook
- [mdBook](https://rust-lang.github.io/mdBook/index.html)
- インストールとgithub actionsでgithub pagesにデプロイできる
- SUMMARYにすべてのリンクを書かないと、下階層のページがリンクされない
- コードブロックの折り返しcss/jsを使ってコードとコメントを読みやすくした。参考にした、というかコピーアンドペーストさせていただた記事[コードブロックに折り返しボタンを実装する](https://mizunosame.blogspot.com/2024/11/code-block-text-wrapping-button.html)
