# Bevyのレンダリング技術の変遷と学び

### Bevy Github discussionsでのまとめ
- [A walkthrough of bevy's rendering](https://github.com/bevyengine/bevy/discussions/9897)
- 

### Bevy 0.6 リリースノート
- シーンはレンダリングワールドのビューから生成される
- ビューエンティティは、ビューデータとビューロジックをもつエンティティ
- カメラはビューの一種に過ぎない
- ビューはレンダリングアプリRender Appに定義される
- ビューはRenderPhase<T: PhaseItem>コンポーネントを持つ。ここでTは各フェーズで適応されるtypeとscopeを定義する
- RenderPhaseとは、描かれるエンティティのリスト
- エンティティは、DrawFunctionsのGPUコマンドで描画される
- DrawFuncionsはDrawCommands（Bevy組み込みのSetStandardMaterialBindGroup、DrawMesh、SetItemPipelineなど）で構成される
- Render Graph Nodeは、各RenderPhaseのエンティティを繰り返し、DrawFunctionsを実行することで、特定のビューのRenderPhaseをGPUコマンドに変換する ??
- bevy_core_pipelineが実装された
- Materials トレイトとMaterialPluginの実装
- SpecializedMaterialは、カスタムエンティティキーを用いた特殊なカスタムシェーダーとパイプラインを可能にする
- 
