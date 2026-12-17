# データサイエンスに関するcratesなどの整理
できるだけRustだけで進めるための試行錯誤

### 機械学習
- [Burn](Burn/learning.md)
- [Candle](https://github.com/huggingface/candle)
    - よくもわるくもhuggingfaceという感じ
    - pytorchのような低レベルAPIもあるし、layerの実装もあるが、あくまでCandleのややhighレベルな実装を用いる感じになりそう
    - モデルは豊富なので、Burnと併用できないか検証してみるのが楽しそう
    - ただし、cuda専用っぽいのが難点

### 前処理
- Burnを用いるなら、ほぼすべてBurnでできる（[Burn](Burn/learning.md)）
- そのほかのcratesを用いる場合について調べていく
