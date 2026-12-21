# rustを扱う上でのこまごま

### Rust-GlancerをLSPとして使用
- Rust-Analyzerは標準的なLSPだけれど、メモリ消費や逐次的なチェック、リアルタイムのデバッグが重かった
- メモリ効率に特化したLSPであるRust-Glancerに切り替えた。リアルタイム性はないが、むしろそれが軽快で、実装中に警告が出ないのも逆に気が散らなくて、自分には合っていた。
- [Rust-Glancer](https://rust-glancer.github.io/)

### Cargo doc md
- Cargo docでクレートのドキュメントをローカルに作成できる
- 作成されたドキュメントはHTML形式で人が見るには見やすいが、LLMとの協働では、トークン消費が気になる
- jsonでもよいのかもしれないが、記号やネストによってトークン消費が増えることがある
- Cargo doc（というかrustdoc）でjsonを作成し、それをマークダウンに変更するクレートがあってよい感じだった
- [cargo-doc-md](https://github.com/Crazytieguy/cargo-doc-md)
- 使用する際は、`cargo install cargo-doc-md`でインストールして、`cargo doc-md`

### derive付与の挙動
- #[derive(...)] は 1つの型（struct, enum, union）に対して適用する属性なので、複数の型を一度に指定することはできない。つまり、 「複数の struct をまとめて derive する」はできない。
- 複数の struct に同じ derive を適用する場合は、マクロを使うが、よっぽどたくさんの型を作成するのでなければ手書きが早い気がする。
```rust
Rustmacro_rules! define_struct {
    ($name:ident) => {
        #[derive(Debug, Clone)]
        struct $name {
            value: i32,
        }
    };
}

define_struct!(Foo);
define_struct!(Bar);
```

### RON
- JSON(JavaScript Object Notation)ではない、[Rusty Object Notation](https://github.com/ron-rs/ron)
- RUSTの記法を模した記述ができる、末カンマが許される、コメントアウトが許される
- `[dependencies] ron=??`が必要

### コーディングにおける名称
- {}は波かっこ
- [括弧(){}[]の英語](https://zenn.dev/ynakamura/articles/790a5a8bd2e2a8d0c271)
- ```Rust
  use Bevy::prelude::*;
  ```
  の*は、[glob演算子](https://doc.rust-jp.rs/book-ja/ch07-04-bringing-paths-into-scope-with-the-use-keyword.html#glob%E6%BC%94%E7%AE%97%E5%AD%90)

### Cargo dependencies
- dev-dependencies, build-dependenciesがあって、設定してみたが、うまく動かなかった
- 

### 返り値を明示
- デバッグを兼ねて返り値を指定しておく
- -> Selfとするかどうかで、最後の式にセミコロンで出力なしにするかそうでないかがわかれる