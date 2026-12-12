# bevy-custom-render-phaseの写経
Bevyの公式例[custom render phase]()<br>
の[写経]()<br>
の学習記録

以下の各項目とモジュール分割は個人的な実装<br>
解説はnemotron 3.5 super VLを使用<br>
※weslの解説はgemini notebookを使用


```rust
mod descriptor_annotated;
mod phase_item_annotated;
mod getbatch_annotated;
mod extract_camera_phases_annotated;
mod queue_custom_meshes_annotated;
mod custom_draw_system_annotated;

```


## descriptor
```rust
use bevy_custom_render_phase_practice::*;

use crate::custom_render_phase::SHADER_ASSET_PATH;

// ============================================================================
// descriptor_annotated.rs
// made by neotron 3.5 super VL
//
// Bevy 0.20 対応。カスタムレンダーパイプラインリソース `StencilPipeline` と
// その初期化システム `init_stencil_pipeline`、および `SpecializedMeshPipeline`
// トレイトの実装を注釈付きで解説したファイルです。
//
// このファイルは `src/custom_render_phase/descriptor.rs` と同じ階層に
// 配置します。元のファイルを直接編集せず、学習・比較用の参考実装
// として保持します。
//
// 実際にビルドに組み込む場合は、親モジュール
// (`src/custom_render_phase.rs`) に `mod descriptor_annotated;` を追加し、
// `mod descriptor;` を削除（またはコメントアウト）して重複定義を避け、
// `use` 文も `descriptor_annotated` 経由に差し替えてください。
//
// ============================================================================

// ----------------------------------------------------------------------------
// 概要
//
// `StencilPipeline` は、Bevy標準の `MeshPipeline` を再利用しつつ、カスタム
// WESL シェーダー（`custom_stencil.wesl`）を組み合わせたレンダーパイプライン
// リソースです。`SpecializedMeshPipeline` トレイトを実装することで、
// メッシュの頂点レイアウトやトポロジーに応じて `RenderPipelineDescriptor`
// を動的に構築（特殊化）できます。

// ============================================================================
// StencilPipeline リソース
// ============================================================================

/// カスタムレンダーパイプラインリソース。
///
/// Bevy標準の `MeshPipeline`（ビュー・メッシュバインドグループレイアウトを
//  保持）と、カスタムシェーダーアセットへのハンドルを保持します。
/// `#[derive(Resource)]` によりレンダーアプリのリソースとして登録され、
/// `queue_custom_meshes` や `SpecializedMeshPipeline::specialize` から参照されます。
#[derive(Resource)]
pub struct StencilPipeline {
    /// Bevy標準のメッシュパイプライン。ビュー行列・射影行列等を含む
    /// バインドグループ0のレイアウト（`view_layout.main_layout`）や、
    /// 空レイアウト（`view_layout.empty_layout`）、モデル行列専用の
    /// メッシュレイアウト（`mesh_layouts.model_only`）を再利用します。
    /// これにより、独自パイプラインでありながらBevyの標準ビューユニフォーム
    /// およびメッシュユニフォームとの互換性を維持できます。
    pub mesh_pipeline: MeshPipeline,

    /// カスタムシェーダーアセット（`custom_stencil.wesl`）へのハンドル。
    /// `asset_server.load(SHADER_ASSET_PATH)` で非同期にロードされ、
    /// パイプラインの頂点シェーダ・フラグメントシェーダとして使用されます。
    pub shader_handle: Handle<Shader>,
}

/// `StencilPipeline` リソースを初期化するシステム。
///
/// `RenderStartup` スケジュールで実行され、`MeshPipelineSystems` の完了後に
/// 実行されるよう順序制約（`.after(MeshPipelineSystems)`）がつけられます。
/// これは `MeshPipeline` リソースが先に初期化されている必要があるためです。
///
/// コマンドバッファ。リソースの挿入やエンティティのスポーンなどを記録します。
pub fn init_stencil_pipeline(
    // コマンドバッファ。リソースの挿入やエンティティのスポーンなどを記録します。
    mut commands: Commands,
    // レンダーアプリの `MeshPipeline` リソースへの参照。
    mesh_pipeline: Res<MeshPipeline>,
    // アセットサーバー。シェーダーなどのアセットを非同期ロードします。
    asset_server: Res<AssetServer>,
) {
    commands.insert_resource(
        StencilPipeline {
            // `MeshPipeline` は `Clone` 可能で、ビュー・メッシュレイアウトを
            // コピーして保持します。
            mesh_pipeline: mesh_pipeline.clone(),
            // カスタムシェーダーをロード。ロード完了までハンドルは
            // 未ロード状態ですが、パイプライン記述子構築時にハンドル自体を
            // 参照するだけなので問題ありません（実際のシェーダ処理は
            // ロード完了後にGPUへ渡されます）。
            shader_handle: asset_server.load(SHADER_ASSET_PATH),
        }
    );
}

// ============================================================================
// SpecializedMeshPipeline トレイトの実装
// ============================================================================

/// `SpecializedMeshPipeline` は、パイプラインキャッシュ (`PipelineCache`) と
/// 連携し、メッシュのキー（`MeshPipelineKey`）や頂点レイアウトに応じて
/// `RenderPipelineDescriptor` を動的に構築するトレイトです。
///
/// `SpecializedMeshPipelines<StencilPipeline>` リソースがキャッシュを管理し、
/// 同一キー・レイアウトに対しては重複してパイプラインを作成しません。
impl SpecializedMeshPipeline for StencilPipeline {
    /// 特殊化キーの型。`MeshPipelineKey` は MSAAサンプル数、ターゲットカラー
    /// フォーマット、プリミティブトポロジーなどのビットフラグを持ち、
    /// パイプラインの一意性を決定します。
    type Key = MeshPipelineKey;

    /// レンダーパイプライン記述子を特殊化して生成します。
    ///
    /// 引数:
    ///   `key`     - `MeshPipelineKey`。MSAA設定、カラーフォーマット、トポロジー等。
    ///   `layout`  - `MeshVertexBufferLayoutRef`。メッシュの頂点バッファレイアウトへの参照。
    ///
    /// 戻り値: `Result<RenderPipelineDescriptor, SpecializedMeshPipelineError>`。
    /// 特殊化に成功すればパイプライン記述子、失敗すればエラーを返します。
    fn specialize(
        &self,
        key: Self::Key,
        layout: &MeshVertexBufferLayoutRef,
    ) -> Result<RenderPipelineDescriptor, SpecializedMeshPipelineError> {
        let mut shader_defs = Vec::new();
        let mut vertex_attributes = Vec::new();

        // ----------------------------------------------------------------
        // メッシュの位置データのみを取得する
        // 本サンプルではメッシュの位置情報のみを使用し、法線・UV等は使用しない。
        // ----------------------------------------------------------------
        if layout.0.contains(Mesh::ATTRIBUTE_POSITION) {
            // 圧縮頂点（`MeshCompressionArgs`）が有効であれば、シェーダー定義を追加し
            // シェーダー側で圧縮位置を展開（`decompress_vertex_position`）する。
            if layout
                .0
                .get_attribute_compression()
                .contains(MeshAttributeCompressionFlags::COMPRESS_POSITION)
            {
                shader_defs.push("VERTEX_POSITIONS_COMPRESSED".into());
            }

            // シェーダーの location(0) に POSITION 属性を配置する。
            vertex_attributes.push(Mesh::ATTRIBUTE_POSITION.at_shader_location(0));
        }

        // 頂点属性リストから `VertexBufferLayout` を生成する。
        // 属性が見つからない場合（`None`）は特殊化失敗として `?` でエラーを返す。
        let vertex_buffer_layout = layout.0.get_layout(&vertex_attributes)?;

        // ビュー uniform 用のバインドグループレイアウトを取得。
        // `MeshPipelineViewLayoutKey::from(key)` から、MSAAやフォーマットに応じた
        // ビューレイアウトキーを生成し、`MeshPipeline::get_view_layout` で取得。
        let view_layout = self.mesh_pipeline.get_view_layout(MeshPipelineViewLayoutKey::from(key));

        // ----------------------------------------------------------------
        // RenderPipelineDescriptor を構築
        // ----------------------------------------------------------------
        Ok(RenderPipelineDescriptor {
            label: Some("Specialized Mesh Pipeline".into()),

            // デフォルトのメッシュパイプラインを再利用し、同じバインドグループを
            // 使用する。これによりビュー・メッシュユニフォームとの整合性が取れる。
            layout: vec![
                view_layout.main_layout,   // binding group 0: view uniform (ビュー行列等)
                view_layout.empty_layout,  // binding group 1: empty (マテリアル未使用パス)
                self.mesh_pipeline.mesh_layouts.model_only.clone(), // binding group 2: mesh uniform (モデル行列)
            ],

            // 頂点シェーダーの設定。
            vertex: VertexState {
                shader: self.shader_handle.clone(),
                shader_defs: shader_defs.clone(),
                buffers: vec![vertex_buffer_layout],
                ..default()
            },

            // フラグメントシェーダーの設定。
            fragment: Some(FragmentState {
                shader: self.shader_handle.clone(),
                shader_defs,
                // カラーターゲットは1つ。フォーマットは `key.target_format()`
                // （スワップチェーンやビューテクスチャのフォーマット）に合わせる。
                targets: vec![Some(ColorTargetState {
                    format: key.target_format(),
                    blend: None,          // ブレンドなし（ステンシルパスでは不要）
                    write_mask: ColorWrites::ALL, // すべての色チャンネルに書き込み
                })],
                ..default()
            }),

            // プリミティブ設定。
            // カリングモードを裏面カリング（Back）に設定し、表面だけを描画。
            primitive: PrimitiveState {
                topology: key.primitive_topology(),       // キーからトポロジーを取得
                strip_index_format: key.strip_index_format(), // ストリップ形式のインデックスフォーマット
                cull_mode: Some(Face::Back),              // 裏面をカリング
                ..default()
            },

            // MSAA、深度ステンシルなどはデフォルト（..default()）。
            // 本サンプルでは `custom_draw_system` 側で深度ステンシルアタッチメントを
            // `None` にしているため、ここではパイプラインの深度ステンシル状態もデフォルト。
            ..default()
        })
    }
}

// ============================================================================
// 補足: Bevy 0.20 における主なAPIと役割
// ============================================================================
//
// - `Resource` (bevy_ecs): リソースとして登録するためのderiveマクロ。
// - `MeshPipeline` (bevy_pbr): ビュー・メッシュバインドグループレイアウトを
//   保持するBevy標準パイプラインリソース。
// - `Handle<Shader>` (bevy_asset): シェーダーアセットへの非同期ロードハンドル。
// - `SpecializedMeshPipeline` (bevy_render::render_resource):
//   パイプラインをキー・レイアウトごとに動的特殊化するトレイト。
// - `type Key = MeshPipelineKey` (bevy_pbr): MSAA/フォーマット/トポロジー等の
//   パイプライン一意性キー。
// - `MeshPipelineKey::target_format()` / `primitive_topology()` / `strip_index_format()`:
//   キーから各種パイプライン設定を取り出すメソッド。
// - `MeshVertexBufferLayoutRef` (bevy::mesh): 頂点バッファレイアウトへの参照。
// - `Mesh::ATTRIBUTE_POSITION` / `at_shader_location(0)`:
//   頂点属性とシェーダーのlocationの紐付け。
// - `MeshAttributeCompressionFlags::COMPRESS_POSITION` (bevy::mesh):
//   圧縮頂点位置フラグ。
// - `MeshPipelineViewLayoutKey::from(key)`: ビューレイアウトキー生成。
// - `MeshPipeline::get_view_layout(...)`: ビュー uniform バインドグループレイアウト取得。
// - `RenderPipelineDescriptor` (bevy_render::render_resource): GPUパイプライン記述子。
// - `VertexState` / `FragmentState` / `ColorTargetState`:
//   シェーダーステージおよびカラーターゲットの設定。
// - `PrimitiveState` (bevy_render::render_resource): トポロジー・カリング等の原始形状設定。
// - `Face::Back` (bevy_render::render_resource): 裏面カリング。
// - `ColorWrites::ALL` (bevy_render::render_resource): 全色チャンネル書き込み許可。
// - `SpecializedMeshPipelineError` (bevy_render::render_resource): 特殊化失敗エラー。
// - `commands.insert_resource(...)` (bevy_ecs::system::Commands): リソース挿入。
//
// ============================================================================
// 補足: このファイルを実際にビルドに組み込む場合
// ============================================================================
//
// 1. `src/custom_render_phase.rs` のモジュール宣言を差し替え:
//
//    mod descriptor_annotated;   // 追加
//    // mod descriptor;          // 削除またはコメントアウト
//
// 2. 同じく `src/custom_render_phase.rs` の `use` 文を差し替え:
//
//    use descriptor_annotated::{StencilPipeline, init_stencil_pipeline;}
//
// 3. 元の `descriptor.rs` はディスク上に残しておき、参照用として比較に使ってください。
//
// ============================================================================

```

## phase_item
```rust

use bevy_custom_render_phase_practice::*;

// ============================================================================
// phase_item_annotated.rs
// made by neotron 3.5 super VL
//
// Bevy 0.20 対応。カスタムレンダーフェーズ（ステンシルパス）の
// フェーズアイテム構造体 `Stencil3d` と、それに関連する描画コマンド
// エイリアス `DrawMesh3dStencil`、および各種トレイト実装を注釈付きで
// 解説したファイルです。
//
// このファイルは `src/custom_render_phase/phase_item.rs` と同じ階層に
// 配置します。元のファイルを直接編集せず、学習・比較用の参考実装
// として保持します。
//
// 実際にビルドに組み込む場合は、親モジュール
// (`src/custom_render_phase.rs`) に `mod phase_item_annotated;` を追加し、
// `mod phase_item;` を削除（またはコメントアウト）して重複定義を
// 避け、`use` 文も `phase_item_annotated` 経由に差し替えてください。
//
// ============================================================================

// ----------------------------------------------------------------------------
// 描画コマンドのタプル型エイリアス
//
// Bevy のレンダーフェーズでは、1 つのフェーズアイテムを描画する際に

/// カスタムレンダーフェーズ `Stencil3d` の描画コマンドをまとめた型エイリアス。
///
/// `SortedRenderPhase::render` は登録済みの全 `PhaseItem` に対して、各アイテムが
/// 指定する「描画関数 (`DrawFunctionId`)」を実行します。描画関数は複数の
/// [`RenderCommand`](bevy_render::render_phase::RenderCommand) をタプルで合成することで
/// 構築でき、タプルの各要素がレンダーパス上で順番に実行されます。
///
/// 本サンプルでは以下のコマンドを順に実行します:
///
///   1. `SetItemPipeline`              - キャッシュ済みレンダーパイプラインをパスにバインド
///   2. `SetMeshViewBindGroup<0>`      - ビュー（カメラ）情報をバインドグループ0に設定
///   3. `SetMeshViewEmptyBindGroup<1>` - バインドグループ1に空レイアウトを設定
///   4. `SetMeshBindGroup<2>`          - メッシュ（ワールド変換等）をバインドグループ2に設定
///   5. `DrawMesh`                     - インデックス/非インデックス描画コマンドを発行
///
/// 各コマンドは `bevy_render::render_phase::RenderCommand` トレイトを実装しており、
/// タプルにまとめることで 1 つの `Draw` 関数として扱われます。
/// `Draw` 関数は `DrawFunctions<Stencil3d>` リソースに登録され、
/// `custom_draw_system` 側で `custom_draw_functions.read().id::<DrawMesh3dStencil>()` により
/// ID を取得してフェーズアイテムに紐付けます。
pub type DrawMesh3dStencil = (
    SetItemPipeline,              // パイプラインをレンダーパスに設定 (group相当)
    SetMeshViewBindGroup<0>,      // グループ0にビュー情報（ビュー・射影行列等）をバインディング
    SetMeshViewEmptyBindGroup<1>, // グループ1に空のバインディングを設定 (マテリアル未使用パス)
    SetMeshBindGroup<2>,          // グループ2にMesh（モデル行列等）をバインディング
    DrawMesh,                     // メッシュドロー (pass.draw_indexed / pass.draw) をコール
);

// ----------------------------------------------------------------------------
// フェーズアイテム構造体 Stencil3d
//
// レンダーワールド内で 1 つの描画対象（エンティティ）に対応するデータを保持し、
// `ViewSortedRenderPhases<Stencil3d>` によって管理されます。
// ソート対象のフェーズアイテムなので、`SortedPhaseItem` トレイトも実装します。

/// カスタムレンダーフェーズで描画するエンティティごとのデータ構造体。
///
/// `ViewSortedRenderPhase`（`ViewSortedRenderPhases<Stencil3d>`）に登録される
/// 項目の1つです。ソート順（カメラからの距離）やパイプラインID、描画関数ID、
/// バッチ範囲など、描画に必要な情報をすべて保持します。
pub struct Stencil3d {

    /// ビュー（カメラ）からの距離に基づいてオブジェクトをソートするための情報。
    /// `bevy::core_pipeline::core_3d::TransparentSortingInfo3d` は、不透明/半透明
    /// 3Dオブジェクトのソートに使用される位置情報（ワールド空間の中心点等）を保持します。
    ///
    /// `recalculate_sort_keys` で `view.rangefinder3d()` と併用し、実際の
    /// ソートキー（距離）に変換されます。
    pub sorting_info: TransparentSortingInfo3d,

    /// ソート用の距離。`FloatOrd` は `f32` を全順序（Total Order）で比較可能にした
    /// ラッパー型で、`NaN` を含む値でも安全にソートできます。
    /// 小さい値ほど先に描画されます（ステンシルパスでは特に順序に意味を持たせない
    /// ことも多いですが、SortedPhaseItem 実装のため定義が必要です）。
    pub distance: FloatOrd,

    /// メインワールドのエンティティ (`Entity`) とレンダーワールドのエンティティ
    /// (`MainEntity`) のペア。
    ///
    /// Bevy のパイプライン化レンダラーでは、メインワールドのゲームエンティティが
    /// `ExtractSchedule` 経由でレンダーワールドに複製（抽出）されます。このとき
    /// 両者の対応関係を保持する必要があり、`PhaseItem::entity()` / `main_entity()`
    /// でそれぞれ返します。
    pub entity: (Entity, MainEntity),

    /// キャッシュされたレンダーパイプライン ID。
    /// `SpecializedMeshPipeline::specialize` の結果として `PipelineCache` に登録され、
    /// `CachedRenderPipelineId` として取得されます。描画時に `SetItemPipeline`
    /// コマンドがこの ID から実際の `RenderPipeline` を引き当てます。
    pub pipeline: CachedRenderPipelineId,

    /// 描画関数 ID (`DrawFunctionId`)。
    /// `DrawFunctions<Stencil3d>` リソース内のどの描画関数（本サンプルでは
    /// `DrawMesh3dStencil`）を使用するかを識別します。
    pub draw_function: DrawFunctionId,

    /// バッチの範囲。1 つのドローコールで描画するインスタンスの範囲を示します。
    /// 通常は `0..1`（1インスタンス）ですが、バッチング時に複数インスタンスを
    /// まとめて描画する範囲に広げられます。
    pub batch_range: Range<u32>,

    /// フェーズ項目の追加インデックス。
    /// 動的オフセットや間接パラメータのインデックスなど、バッチ範囲に加えて
    /// 必要な付随的インデックスを格納します。本サンプルでは使用しないため
    /// `PhaseItemExtraIndex::None` とします。
    pub extra_index: PhaseItemExtraIndex,

    /// メッシュがインデックスバッファを使用しているかどうかのフラグ。
    /// `true` の場合 `pass.draw_indexed`、`false` の場合 `pass.draw` が使われます。
    /// `DrawMesh` コマンド内部およびバッチ準備処理 (`indexed`) で参照されます。
    pub indexed: bool,
}

// ----------------------------------------------------------------------------
// PhaseItem トレイトの実装
//
// `bevy_render::render_phase::PhaseItem` は、レンダーフェーズに登録される
// 1 項目が実装すべき基礎インターフェースです。

impl PhaseItem for Stencil3d {
    /// このアイテムに対応するレンダーワールドのエンティティを返します。
    #[inline]
    fn entity(&self) -> Entity {
        self.entity.0
    }

    /// このアイテムに対応するメインワールドのエンティティを返します。
    #[inline]
    fn main_entity(&self) -> MainEntity {
        self.entity.1
    }

    /// このアイテムに紐づく描画関数の ID を返します。
    #[inline]
    fn draw_function(&self) -> DrawFunctionId {
        self.draw_function
    }

    /// バッチ範囲の不変参照を返します。
    #[inline]
    fn batch_range(&self) -> &Range<u32> {
        &self.batch_range
    }

    /// バッチ範囲の可変参照を返します（バッチング時に書き換え用）。
    #[inline]
    fn batch_range_mut(&mut self) -> &mut Range<u32> {
        &mut self.batch_range
    }

    /// 追加インデックスの値を返します。
    #[inline]
    fn extra_index(&self) -> PhaseItemExtraIndex {
        self.extra_index.clone()
    }

    /// バッチ範囲と追加インデックスの可変参照のペアを返します。
    #[inline]
    fn batch_range_and_extra_index_mut(&mut self) -> (&mut Range<u32>, &mut PhaseItemExtraIndex) {
        (&mut self.batch_range, &mut self.extra_index)
    }
}

// ----------------------------------------------------------------------------
// CachedRenderPipelinePhaseItem トレイトの実装
//
// `bevy_render::render_phase::CachedRenderPipelinePhaseItem` は、パイプラインキャッシュ
// (`PipelineCache`) から高速にパイプラインを引き当てるためのマーカー的トレイトです。

impl CachedRenderPipelinePhaseItem for Stencil3d {
    /// キャッシュされたレンダーパイプライン ID を返します。
    #[inline]
    fn cached_pipeline(&self) -> CachedRenderPipelineId {
        self.pipeline
    }
}

// ----------------------------------------------------------------------------
// SortedPhaseItem トレイトの実装
//
// `bevy_render::render_phase::SortedPhaseItem` は、複数アイテムを1つのバッファに
// 集めて一度にソートするフェーズアイテム用トレイトです。半透明オブジェクトなど
// 描画順序が重要なパスで使用されます。本サンプルではステンシルパスでも
// `SortedRenderPhase` を採用しており、このトレイトを実装しています。

impl SortedPhaseItem for Stencil3d {
    /// ソートキーの型。小さい値ほど先に描画されます。
    type SortKey = FloatOrd;

    /// このアイテムのソートキー（距離）を返します。
    #[inline]
    fn sort_key(&self) -> Self::SortKey {
        self.distance
    }

    /// アイテム集合全体をソートキーに従って並べ替えます。
    ///
    /// `bevy_render::render_phase::sort_phase_system` から呼ばれ、`IndexMap`
    /// 上の各アイテムを `distance`（`FloatOrd`）で昇順にソートします。
    fn sort(items: &mut IndexMap<(Entity, MainEntity), Stencil3d, EntityHash>) {
        items.sort_by_key(|_, phase_item: &Stencil3d| phase_item.distance);
    }

    /// ビューごとのソートキーを再計算します。
    ///
    /// `view.rangefinder3d()` でビューポート・カメラに対する距離測定器を取得し、
    /// `sorting_info.sort_distance(&rangefinder)` でカメラからの距離を算出して
    /// `distance` に書き戻します。これにより、カメラ移動に合わせて描画順序が
    /// 毎フレーム更新されます。
    fn recalculate_sort_keys(
        items: &mut IndexMap<(Entity, MainEntity), Self, EntityHash>,
        view: &ExtractedView,
    ) {
        let rangefinder = view.rangefinder3d();
        for item in items.values_mut() {
            item.distance = FloatOrd(item.sorting_info.sort_distance(&rangefinder));
        }
    }

    /// このアイテムがインデックスメッシュを対象としているかを返します。
    #[inline]
    fn indexed(&self) -> bool {
        self.indexed
    }
}

// ============================================================================
// 補足: Bevy 0.20 における主なAPIと役割
// ============================================================================
//
// - `FloatOrd` (bevy::math): f32 を全順序比較可能にしたラッパー。ソートキーに使用。
// - `TransparentSortingInfo3d` (bevy::core_pipeline::core_3d): 3Dソート用位置情報。
// - `EntityHash` (bevy::ecs::entity): `IndexMap<(Entity, MainEntity), ...>` のキー用ハッシャ。
// - `MainEntity` (bevy::render::sync_world): レンダーワールド側のエンティティ識別子。
// - `PhaseItem` (bevy_render::render_phase): フェーズアイテムの基礎インターフェース。
// - `SortedPhaseItem` (bevy_render::render_phase): ソート対象フェーズアイテム用トレイト。
// - `CachedRenderPipelinePhaseItem` (bevy_render::render_phase): パイプラインキャッシュ連携用。
// - `DrawFunctionId` (bevy_render::render_phase): 描画関数を識別するID。
// - `PhaseItemExtraIndex` (bevy_render::render_phase): バッチ範囲に付随する追加インデックス。
// - `IndexMap` (indexmap): 順序保持マップ。フェーズアイテムの保持に使用。
//
// ============================================================================
// 補足: このファイルを実際にビルドに組み込む場合
// ============================================================================
//
// 1. `src/custom_render_phase.rs` のモジュール宣言を差し替え:
//
//    mod phase_item_annotated;   // 追加
//    // mod phase_item;          // 削除またはコメントアウト
//
// 2. 同じく `src/custom_render_phase.rs` の `use` 文を差し替え:
//
//    use phase_item_annotated::{Stencil3d, DrawMesh3dStencil};
//
// 3. 元の `phase_item.rs` はディスク上に残しておき、参照用として比較に使ってください。
//
// ============================================================================
```


## getbatch

```rust

use bevy_custom_render_phase_practice::*;

use super::descriptor_annotated::StencilPipeline;

// ============================================================================
// getbatch_annotated.rs
// made by neotron 3.5 super VL
//
// Bevy 0.20 対応。バッチデータ取得用トレイト `GetBatchData` および
// `GetFullBatchData` の `StencilPipeline` 向け実装を注釈付きで解説した
// ファイルです。
//
// このファイルは `src/custom_render_phase/getbatch.rs` と同じ階層に
// 配置します。元のファイルを直接編集せず、学習・比較用の参考実装
// として保持します。
//
// 実際にビルドに組み込む場合は、親モジュール
// (`src/custom_render_phase.rs`) に `mod getbatch_annotated;` を追加し、
// `mod getbatch;` を削除（またはコメントアウト）して重複定義を避けてください。
//
// ============================================================================

// ----------------------------------------------------------------------------
// 概要
//
// `StencilPipeline` は `bevy_render::batching::gpu_preprocessing` モジュールが
// 提供する 2 つのトレイトを実装します。これにより、Bevy の統合バッチ処理
// および GPU プレプロセッシング機構と連携し、メッシュインスタンスの
// 変換データ（`MeshUniform`）や間接描画パラメータを効率的に GPU バッファ
// へ転送できます。
//
//  1. `GetBatchData`  - CPU側でユニフォームバッファを構築するモード
//                      (`RenderMeshInstances::CpuBuilding`) で使用。
//  2. `GetFullBatchData` - GPU側バッファ構築 / MDI (Multi Draw Indirect) モード
//                        (`RenderMeshInstances::GpuBuilding`) で使用。
//
// どちらのモードで動作するかは、レンダーアプリの `GpuPreprocessingSupport`
// リソースおよび `RenderMeshInstances` の状態によります。本サンプルでは両方
// を実装し、どちらのモードでも正しく動作するようにしています。

// ============================================================================
// GetBatchData トレイトの実装
// ============================================================================

/// `GetBatchData` は、CPU側ビルドモードにおいて、1 つのフェーズアイテムに
/// 対応するバッチデータ（ユニフォームバッファに書き込むデータ）を取得する
/// トレイトです。
///
/// `batch_and_prepare_sorted_render_phase`（`RenderSystems::PrepareResources`）
/// から呼ばれ、`MeshUniform` を生成して `BatchedInstanceBuffers` に書き込む
/// ために使用されます。
impl GetBatchData for StencilPipeline {
    /// システムパラメータの型。
    /// `SRes<T>` は「システムパラメータとして注入可能なリソース参照」を表す
    /// ライフタイム非依存のラッパー（`bevy::ecs::system::lifetimeless::SRes`）です。
    /// ここではレンダーメッシュインスタンスとメッシュアロケータを参照します。
    type Param = (SRes<RenderMeshInstances>, SRes<MeshAllocator>);

    /// バッチセット比較データの型。
    /// 異なる `AssetId<Mesh>` を持つメッシュは同じバッチセットにまとめられないよう、
    /// メッシュアセットIDを比較キーとして使用します。
    type BatchSetCompareData = AssetId<Mesh>;

    /// バッチ比較データの型。
    /// 本サンプルではバッチ内での細かい比較キーを持たないため単位型 `()` とします。
    type BatchCompareData = ();

    /// バッファデータの型。
    /// メッシュインスタンスの変換情報を格納する `MeshUniform` です。
    type BufferData = MeshUniform;

    /// バッチデータを取得して返します。
    ///
    /// 戻り値は `(BufferData, Option<(BatchSetCompareData, BatchCompareData)>)`。
    /// 最初の要素がユニフォームデータ、2番目の要素がバッチセット/バッチ比較キーです。
    fn get_batch_data(
        (mesh_instances, mesh_allocator): &SystemParamItem<Self::Param>,
        (_entity, main_entity): (Entity, MainEntity),
    ) -> Option<(
        Self::BufferData,
        Option<(Self::BatchSetCompareData, Self::BatchCompareData)>,
    )> {
        // `RenderMeshInstances` は CpuBuilding / GpuBuilding の2種類の状態を持ちます。
        // GetBatchData は CPUビルドモードで呼ばれる想定なので、CpuBuilding でない場合は
        // エラーログを出力して None を返します。
        let RenderMeshInstances::CpuBuilding(ref mesh_instances) = **mesh_instances else {
            error!(
                "`get_batch_data` should never be called in GPU mesh uniform building mode"
            );
            return None;
        };

        // メインエンティティに対応するメッシュインスタンスを取得。
        let mesh_instance = mesh_instances.get(&main_entity)?;

        // メッシュアロケータから頂点スライスの開始インデックスを取得し、
        // 頂点バッファ内での開始位置を決定。取得できなければ 0 を使用。
        let first_vertex_index = match mesh_allocator.mesh_vertex_slice(&mesh_instance.mesh_asset_id()) {
            Some(mesh_vertex_slice) => mesh_vertex_slice.range.start,
            None => 0,
        };

        // メタデータスライス（圧縮頂点用のAABB情報等）の開始インデックスを取得。
        let metadata_index = mesh_allocator
            .mesh_metadata_slice(&mesh_instance.mesh_asset_id())
            .map(|mesh_metadata_slice| mesh_metadata_slice.range.start);

        // MeshUniform を構築。
        // 引数: transforms, first_vertex_index, material_bindings_slot,
        //       dynamic_offset, dynamic_offset2, bind_group_index, tag, metadata_index
        let mesh_uniform = MeshUniform::new(
            &mesh_instance.transforms,
            first_vertex_index,
            mesh_instance.material_bindings_index().slot,
            None,
            None,
            None,
            Some(mesh_instance.tag()),
            metadata_index,
        );

        // バッチ比較キーは使用しないため None を返す。
        Some((mesh_uniform, None))
    }
}

// ============================================================================
// GetFullBatchData トレイトの実装
// ============================================================================

/// `GetFullBatchData` は、GPU側ビルドモードおよび MDI（マルチドロー
/// インダイレクト）使用時に、インデックス比較データや間接描画パラメータ
/// メタデータを構築する拡張トレイトです。
impl GetFullBatchData for StencilPipeline {
    /// バッファ入力データの型。
    /// GPUビルド時のインスタンス入力ユニフォーム (`MeshInputUniform`) です。
    type BufferInputData = MeshInputUniform;

    /// インデックスと比較データを取得します。
    ///
    /// GPUビルドモード (`RenderMeshInstances::GpuBuilding`) で呼ばれ、
    /// メッシュインスタンスの `current_uniform_index`（GPUユニフォームバッファ上の
    /// インデックス）を `NonMaxU32` で返します。また、`should_batch()` が真の場合のみ
    /// バッチセット比較キー（メッシュアセットID）を返し、バッチング可能性を判定します。
    fn get_index_and_compare_data(
        (mesh_instances, _): &SystemParamItem<Self::Param>,
        main_entity: MainEntity,
    ) -> Option<(
        NonMaxU32,
        Option<(Self::BatchSetCompareData, Self::BatchCompareData)>,
    )> {
        let RenderMeshInstances::GpuBuilding(ref mesh_instances) = **mesh_instances else {
            error!(
                "`get_index_and_compare_data` should never be called in CPU mesh uniform building mode"
            );
            return None;
        };

        let mesh_instance = mesh_instances.get(&main_entity)?;

        Some((
            NonMaxU32::new(mesh_instance.gpu_specific.current_uniform_index())?,
            mesh_instance
                .should_batch()
                .then_some((mesh_instance.mesh_asset_id(), ())),
        ))
    }

    /// バインドされたバッチデータを取得します。
    ///
    /// CPUビルドモードで呼ばれ、`MeshUniform` を構築して返します。
    /// `GetBatchData::get_batch_data` とほぼ同じ構成ですが、こちらは比較キーを
    /// 返さずバッファデータのみを返します。
    fn get_binned_batch_data(
        (mesh_instances, mesh_allocator): &SystemParamItem<Self::Param>,
        main_entity: MainEntity,
    ) -> Option<Self::BufferData> {
        let RenderMeshInstances::CpuBuilding(ref mesh_instances) = **mesh_instances else {
            error!(
                "`get_binned_batch_data` should never be called in GPU mesh uniform building mode"
            );
            return None;
        };

        let mesh_instance = mesh_instances.get(&main_entity)?;

        let first_vertex_index = match mesh_allocator.mesh_vertex_slice(&mesh_instance.mesh_asset_id()) {
            Some(mesh_vertex_slice) => mesh_vertex_slice.range.start,
            None => 0,
        };

        let metadata_index = mesh_allocator
            .mesh_metadata_slice(&mesh_instance.mesh_asset_id())
            .map(|mesh_metadata_slice| mesh_metadata_slice.range.start);

        Some(MeshUniform::new(
            &mesh_instance.transforms,
            first_vertex_index,
            mesh_instance.material_bindings_index().slot,
            None,
            None,
            None,
            Some(mesh_instance.tag()),
            metadata_index,
        ))
    }

    /// 間接描画パラメータのメタデータを `UntypedPhaseIndirectParametersBuffers` に書き込みます。
    ///
    /// MDI (Multi Draw Indirect) 使用時に、GPUが間接バッファから読み出す描画コマンド
    /// のメタデータ（ベース出力インデックス、バッチセットインデックス、メッシュインデックス、
    /// インスタンス数等）を構築してバッファにセットします。
    fn write_batch_indirect_parameters_metadata(
        indexed: bool,
        base_output_index: u32,
        batch_set_index: Option<NonMaxU32>,
        indirect_parameters_buffers: &mut UntypedPhaseIndirectParametersBuffers,
        indirect_parameters_offset: u32,
    ) {
        let indirect_parameters = IndirectParametersMetadata {
            base_output_index,
            // バッチセットインデックスを u32 に変換。None（バッチング不可）は !0 (すべてビット立て) に。
            batch_set_index: match batch_set_index {
                None => !0,
                Some(batch_set_index) => u32::from(batch_set_index),
            },
            mesh_index: 0,
            early_instance_count: 0,
            late_instance_count: 0,
        };

        // インデックス描画か否かに応じて、indexed / non_indexed バッファに書き分けます。
        if indexed {
            indirect_parameters_buffers
                .indexed
                .set(indirect_parameters_offset, indirect_parameters);
        } else {
            indirect_parameters_buffers
                .non_indexed
                .set(indirect_parameters_offset, indirect_parameters);
        }
    }

    /// バインされたインデックスを取得します。
    ///
    /// 本サンプルでは特定のインデックスを返さないため `None` を返します。
    fn get_binned_index(
        _param: &SystemParamItem<Self::Param>,
        _query_item: MainEntity,
    ) -> Option<NonMaxU32> {
        None
    }
}

// ============================================================================
// 補足: Bevy 0.20 における主なAPIと役割
// ============================================================================
//
// - `GetBatchData`  (bevy_render::batching::gpu_preprocessing): CPUビルドモード用バッチデータ取得。
// - `GetFullBatchData` (bevy_render::batching::gpu_preprocessing): GPUビルド/MDI用バッチデータ取得。
// - `SRes<T>` (bevy::ecs::system::lifetimeless): ライフタイム非依存のシステムパラメータリソース参照。
// - `SystemParamItem<P>` (bevy::ecs::system): システムパラメータの展開済みアイテム参照。
// - `RenderMeshInstances` (bevy::pbr): メッシュインスタンスのCPU/GPUビルド状態を保持。
// - `MeshAllocator` (bevy::render::mesh::allocator): 頂点/メタデータスライスを管理。
// - `MeshUniform` (bevy::pbr): メッシュインスタンスのシェーダー用ユニフォームデータ。
// - `MeshInputUniform` (bevy::pbr): GPUビルド時のインスタンス入力ユニフォーム。
// - `NonMaxU32` (nonmax): u32 のうち `u32::MAX` を除外した型。インデックス表現に使用。
// - `IndirectParametersMetadata` (bevy_render::batching::gpu_preprocessing): 間接描画パラメータメタデータ。
// - `UntypedPhaseIndirectParametersBuffers` (bevy_render::batching::gpu_preprocessing): 間接パラメータバッファ。
// - `AssetId<Mesh>` (bevy::asset): メッシュアセットを一意に識別するID。
// - `SystemParamItem` は `get_batch_data` の第1引数としてタプル展開されます。
//
// ============================================================================
// 補足: このファイルを実際にビルドに組み込む場合
// ============================================================================
//
// 1. `src/custom_render_phase.rs` のモジュール宣言を差し替え:
//
//    mod getbatch_annotated;   // 追加
//    // mod getbatch;          // 削除またはコメントアウト
//
// 2. 元の `getbatch.rs` はディスク上に残しておき、参照用として比較に使ってください。
//
// ============================================================================

```

## extract_camera_phases
```rust

use bevy_custom_render_phase_practice::*;

use super::phase_item_annotated::Stencil3d;

// ============================================================================
// extract_camera_phases_annotated.rs
// made by neotron 3.5 super VL
//
// Bevy 0.20 対応。カメラごとのレンダーフェーズ抽出システム
// `extract_camera_phases` を注釈付きで解説したファイルです。
//
// このファイルは `src/custom_render_phase/extract_camera_phases.rs` と同じ
// 階層に配置します。元のファイルを直接編集せず、学習・比較用の参考実装
// として保持します。
//
// 実際にビルドに組み込む場合は、親モジュール
// (`src/custom_render_phase.rs`) に `mod extract_camera_phases_annotated;` を
// 追加し、`mod extract_camera_phases;` を削除（またはコメントアウト）して
// 重複定義を避けてください。
//
// ============================================================================

/// ----------------------------------------------------------------------------
/// 概要
///
/// `extract_camera_phases` は `ExtractSchedule` で実行されるシステムです。
/// メインワールドのアクティブな `Camera3d` を走査し、レンダーワールドの
/// `ViewSortedRenderPhases<Stencil3d>` に対して、ビューごとのフェーズ
/// バッファをフレーム初期化・クリーンアップします。
///
/// Bevy のパイプライン化レンダラーでは、メインワールドのカメラ情報が
/// `Extract` によりレンダーワールドへ抽出され、そこから `RetainedViewEntity`
/// (ビューの固有ID) が生成されます。この ID をキーに `ViewSortedRenderPhases`
/// 内の `SortedRenderPhase<Stencil3d>` を毎フレーム準備します。
///
/// カメラごとのステンシルフェーズ抽出システム。
///
/// `ExtractSchedule` で実行され、メインワールドの `Camera3d` から
///  レンダーワールド側のフェーズバッファを準備します。
pub fn extract_camera_phases(
    // 変更可能な `ViewSortedRenderPhases<Stencil3d>` リソース。
    // `bevy_render::render_phase::ViewSortedRenderPhases` は、
    // `HashMap<RetainedViewEntity, SortedRenderPhase<Stencil3d>>` を内部に持ち、
    // すべてのビューに対するステンシルフェーズを管理します。
    // `ResMut` により読み書き可能なシステムパラメータとして注入されます。
    mut stencil_phases: ResMut<ViewSortedRenderPhases<Stencil3d>>,
    // 抽出されたカメラクエリ。
    // `Extract<Query<(Entity, &Camera), With<Camera3d>>>` は、メインワールドの
    // アクティブな `Camera3d` エンティティと `Camera` コンポーネントを
    // レンダーワールド用に抽出（抽出スケジュール用にスナップショット化）します。
    // `Extract` は `ExtractSchedule` 専用のシステムパラメータで、メインワールド
    // の変更を安全にレンダーワールドへ反映するために使用されます。
    cameras: Extract<Query<(Entity, &Camera), With<Camera3d>>>,
    // 今回のフレームで生存しているビューの `RetainedViewEntity` を保持する
    // ローカル状態。`Local<HashSet<RetainedViewEntity>>` により、システム呼び出し
    // 間で値を保持しつつ、毎フレーム先頭で `clear()` して使い回します。
    mut live_entities: Local<HashSet<RetainedViewEntity>>,
) {
    // まず、前フレームの生存ビュー情報をクリアします。
    live_entities.clear();

    // メインワールドのアクティブカメラを1つずつ処理します。
    for (main_entity, camera) in &cameras {
        // カメラが非アクティブ（is_active == false）の場合はスキップします。
        if !camera.is_active {
            continue;
        }

        // メインカメラの `RetainedViewEntity` を生成します。
        // `RetainedViewEntity::new(main_entity.into(), None, 0)` は、
        //  メインワールドエンティティ -> `MainEntity` への変換、
        //  サブビューインデックス（ここでは常に0、単一ビューを想定）、
        //  を用いてビュー固有のIDを作成します。
        let retained_view_entity = RetainedViewEntity::new(main_entity.into(), None, 0);

        // このビュー用のフェーズバッファを今回のフレーム用に準備します。
        // `ViewSortedRenderPhases::prepare_for_new_frame` は、
        // `HashMap` 内に該当 `RetainedViewEntity` のエントリがなければ
        // 新しい `SortedRenderPhase<Stencil3d>` を作成し、既存なら
        // フレーム開始前の状態にリセットします。
        // Bevy 0.20 では `prepare_for_new_frame(retained_view_entity)` と、
        // 引数は 1 つだけ（binned 版とは異なり `gpu_preprocessing` 引数は不要）。
        stencil_phases.prepare_for_new_frame(retained_view_entity);

        // 今回生存しているビューとして登録します。
        live_entities.insert(retained_view_entity);
    }

    // アクティブでなくなったビュー（前フレームは存在したが今回はカメラが
    // 無効化・削除されたビュー）のクリーンアップを行います。
    // `ViewSortedRenderPhases::retain` は、指定したプレディケートを満たす
    // エントリのみを残し、それ以外を削除します。これにより古いビューの
    // フェーズバッファが自動的に除去され、メモリリークを防ぎます。
    //
    // `retain` のクロージャ引数 `(camera_entity, _)` は
    // `(RetainedViewEntity, &mut SortedRenderPhase<Stencil3d>)` です。
    stencil_phases.retain(|camera_entity, _| live_entities.contains(camera_entity));
}

// ============================================================================
// 補足: Bevy 0.20 における主なAPIと役割
// ============================================================================
//
// - `ExtractSchedule` (bevy_render): メインワールドからレンダーワールドへ
//   データを抽出する専用スケジュール。`extract_camera_phases` はここに登録。
// - `Extract<Q>` (bevy_render::extract_component): ExtractSchedule 用のクエリ
//   パラメータ。メインワールドのデータをスナップショット化して抽出。
// - `ViewSortedRenderPhases<I>` (bevy_render::render_phase):
//   `HashMap<RetainedViewEntity, SortedRenderPhase<I>>` を内部に持つリソース。
//   すべてのビューに対するソート型フェーズを管理。
// - `ViewSortedRenderPhases::prepare_for_new_frame(retained_view_entity)`:
//   ビュー用フェーズバッファをフレーム初期化（Bevy 0.20 は引数1つ）。
// - `ViewSortedRenderPhases::retain(predicate)`:
//   プレディケートを満たさないビューのフェーズを削除（クリーンアップ）。
// - `RetainedViewEntity` (bevy_render::view): ビュー（カメラ）の固有ID。
//   `RetainedViewEntity::new(main_entity, subview_index, view_index)` で生成。
// - `Local<T>` (bevy_ecs::system): システム呼び出し間で状態を保持する
//   システムパラメータ。毎フレーム自動リセットはされず、手動で `clear` 等を行う。
// - `HashSet` (bevy::platform::collections): プラットフォーム共通のHashSet。
//
// ============================================================================
// 補足: このファイルを実際にビルドに組み込む場合
// ============================================================================
//
// 1. `src/custom_render_phase.rs` のモジュール宣言を差し替え:
//
//    mod extract_camera_phases_annotated;   // 追加
//    // mod extract_camera_phases;          // 削除またはコメントアウト
//
// 2. `use extract_camera_phases::extract_camera_phases;` は
//    `use extract_camera_phases_annotated::extract_camera_phases;` に差し替えます。
//
// 3. 元の `extract_camera_phases.rs` はディスク上に残しておき、参照用として比較に使ってください。
//
// ============================================================================
```


## queue_custom_meshes
```rust

use bevy_custom_render_phase_practice::*;

use crate::custom_render_phase::DrawStencil;

use super::descriptor_annotated::StencilPipeline;
use super::phase_item_annotated::{
    Stencil3d,
    DrawMesh3dStencil,
};

// ============================================================================
// queue_custom_meshes_annotated.rs
// made by neotron 3.5 super VL
//
// Bevy 0.20 対応。フェーズにどのメッシュを追加するかを決定・キューイング
// するシステム `queue_custom_meshes` を注釈付きで解説したファイルです。
//
// このファイルは `src/custom_render_phase/queue_custom_meshes.rs` と同じ階層に
// 配置します。元のファイルを直接編集せず、学習・比較用の参考実装
// として保持します。
//
// 実際にビルドに組み込む場合は、親モジュール
// (`src/custom_render_phase.rs`) に `mod queue_custom_meshes_annotated;` を
// 追加し、`mod queue_custom_meshes;` を削除（またはコメントアウト）して
// 重複定義を避け、`use` 文も `queue_custom_meshes_annotated` 経由に
// 差し替えてください。
//
// ============================================================================

// ----------------------------------------------------------------------------
// 概要
//
// `queue_custom_meshes` は `RenderSystems::QueueMeshes` で実行されるシステムです。
// ビューごとに可視メッシュを走査し、`DrawStencil` マーカーを持つメッシュのみを
// カスタムレンダーフェーズ `ViewSortedRenderPhases<Stencil3d>` に登録します。
//
// このシステムの主な責務:
//   1. `DirtySpecializations` を用いて、変更のあった（再特殊化が必要な）メッシュを
//      効率的に抽出し、フェーズから削除／再登録する。
//   2. `pipelines.specialize(...)` でメッシュごとのレンダーパイプラインIDを取得する。
//   3. `Stencil3d` フェーズアイテムを構築し、`custom_phase.add_retained(...)` で登録する。
//   4. メッシュアセットが未ロードの場合は `PendingCustomMeshQueues` に保留し、次フレームへ持ち越す。

// materialのロードが未完了などで特殊化を保留しているメッシュキューを保持する構造体
// PendingQueues参照
#[derive(Default, Deref, DerefMut, Resource)]
pub struct PendingCustomMeshQueues(pub PendingQueues);

/// フェーズにどのメッシュを追加するかを決めて、キューに登録するシステム。
///
/// ここがカスタムレンダーフェーズの「肝」です。`RenderSystems::QueueMeshes`
/// セットに属し、毎フレームの描画対象決定を担います。
pub fn queue_custom_meshes(
    // 描画関数リソース。`DrawFunctions<Stencil3d>` は `Stencil3d` 用のすべての
    // 描画関数（`DrawMesh3dStencil` 等）を読み書きロックの下に保持します。
    // `read()` で読み取りガードを取得し、`id::<DrawMesh3dStencil>()` で
    // 描画関数IDを取得します。
    custom_draw_functions: Res<DrawFunctions<Stencil3d>>,
    // 特殊化パイプラインキャッシュの変更可能リソース。
    // `SpecializedMeshPipelines<StencilPipeline>` は、メッシュキーと頂点レイアウトに
    // 応じた `CachedRenderPipelineId` をキャッシュし、`specialize()` で取得します。
    mut pipelines: ResMut<SpecializedMeshPipelines<StencilPipeline>>,
    // パイプラインキャッシュ。GPUレンダーパイプラインの作成・管理状態を保持。
    pipeline_cache: Res<PipelineCache>,
    // カスタム描画パイプラインリソース。`SpecializedMeshPipeline` の実装対象。
    custom_draw_pipeline: Res<StencilPipeline>,
    // レンダーメッシュアセット。`RenderMesh`（頂点バッファ・インデックスバッファ等の
    // GPUリソース）を `Handle<Mesh>` キーで保持。
    render_meshes: Res<RenderAssets<RenderMesh>>,
    // レンダーメッシュインスタンス。メッシュインスタンスの変換行列等を保持。
    render_mesh_instances: Res<RenderMeshInstances>,
    // バッチインスタンスバッファ（オプション）。GPUプレプロセッシング有効時に
    // `Some` となり、インスタンスト変換データをバッファに格納します。
    maybe_batched_instance_buffers: Option<Res<BatchedInstanceBuffers<MeshUniform, MeshInputUniform>>,>,
    // カスタムレンダーフェーズ（変更可能）。`ViewSortedRenderPhases<Stencil3d>` は
    // `HashMap<RetainedViewEntity, SortedRenderPhase<Stencil3d>>` であり、
    // `get_mut(&retained_view_entity)` でビューごとのフェーズを取得します。
    mut custom_render_phases: ResMut<ViewSortedRenderPhases<Stencil3d>>,
    // ビューごとの可視エンティティクエリ。
    // `(&ExtractedView, &RenderVisibleEntities)` で、現在のビューとそのビューから
    // 見えるエンティティ（`Mesh3d` フィルター付き）を取得します。
    mut views: Query<(&ExtractedView, &RenderVisibleEntities)>,
    // ビューキャッシュ。`retained_view_entity` から `MeshPipelineKey` を引き、
    // パイプライン特殊化用のキーを取得します。
    view_key_cache: Res<ViewKeyCache>,
    // 再特殊化が必要なメッシュの状態。
    // `DirtySpecializations` は、メッシュやマテリアルの変更によりパイプラインを
    // 再特殊化する必要があるエンティティを追跡し、`iter_to_dequeue` / `iter_to_queue`
    // で効率的に列挙します。
    dirty_specializations: Res<DirtySpecializations>,
    // 未ロードメッシュの保留キュー。
    // アセットロード未完了のエンティティを一時保持し、次フレームで再キューイング
    // するためのリソースです。
    mut pending_custom_mesh_queues: ResMut<PendingCustomMeshQueues>,
    // `DrawStencil` マーカーコンポーネントを持つエンティティのクエリ。
    // `Query<(), With<DrawStencil>>` は、マーカーの有無のみを判定します。
    has_marker: Query<(), With<DrawStencil>>,
    // 今回の反復でキューイング済みのエンティティを追跡するスクラッチ領域。
    // `Local<MainEntityHashSet>` により、重複キューイングを防ぎます。
    mut mesh_instances_queued_this_iteration_scratch_space: Local<MainEntityHashSet>,
) {
    // すべてのビューに対して処理を行います。
    for (view, visible_entities) in &mut views {
        // このビューに対応するカスタムフェーズを取得。存在しない場合はスキップ。
        let Some(custom_phase) = custom_render_phases.get_mut(&view.retained_view_entity) else {
            continue;
        };

        // `DrawMesh3dStencil` 描画関数の ID を取得。
        // `DrawFunctions::read()` で読み取りガードを取得し、`id::<T>()` で
        // 登録済みの描画関数IDを引きます（未登録の場合はパニックする可能性があるため、
        // 事前に `add_render_command::<Stencil3d, DrawMesh3dStencil>()` で登録済みである必要があります）。
        let draw_custom = custom_draw_functions.read().id::<DrawMesh3dStencil>();

        // ビューキャッシュからこのビューの MeshPipelineKey を取得。
        // 存在しなければこのビューのパイプライン特殊化は行えずスキップ。
        let Some(&view_key) = view_key_cache.get(&view.retained_view_entity) else {
            continue;
        };

        // デフォルトの mesh3d フィルターを再利用し、このビューで見える Mesh3d エンティティ
        // のセットを取得。存在しなければスキップ。
        let Some(render_visible_mesh_entities) = visible_entities.get::<Mesh3d>() else {
            continue;
        };

        // このビュー用の保留キューを新フレーム用に準備。
        // `PendingCustomMeshQueues::prepare_for_new_frame` は前フレームの保留内容を
        // 今回の処理用にセットアップします。
        let view_pending_custom_mesh_queues = pending_custom_mesh_queues.prepare_for_new_frame(view.retained_view_entity);

        // ------------------------------------------------------------
        // 再特殊化が必要なメッシュと削除されたメッシュをフェーズから除外
        // ------------------------------------------------------------
        // `dirty_specializations.iter_to_dequeue` は、前フレームにフェーズに登録されていたが
        // 今回は削除または再特殊化が必要なメインエンティティを列挙します。
        // これらをフェーズから `remove` して、古い描画命令をクリアします。
        for &main_entity in dirty_specializations.iter_to_dequeue(
            view.retained_view_entity,
            render_visible_mesh_entities,
        ) {
            custom_phase.remove(Entity::PLACEHOLDER, main_entity);
        }

        // ------------------------------------------------------------
        // キューに含めるメッシュの処理
        // ------------------------------------------------------------
        // `dirty_specializations.iter_to_queue` は、今回新たにフェーズに登録すべき
        // （または更新すべき）メイン・レンダーエンティティのペアを列挙します。
        // `mesh_instances_queued_this_iteration_scratch_space` を用いて重複を避けます。
        for (render_entity, visible_entity) in dirty_specializations.iter_to_queue(
            view.retained_view_entity,
            render_visible_mesh_entities,
            &view_pending_custom_mesh_queues.prev_frame,
            &mut mesh_instances_queued_this_iteration_scratch_space,
        ) {
            // マーカーコンポーネント `DrawStencil` が付与されているメッシュのみを
            // キューに追加。`DrawStencil` がなければカスタムパスの対象外なのでスキップ。
            if has_marker.get(*render_entity).is_err() {
                continue;
            }

            // レンダーメッシュインスタンスのキューイングデータを取得。
            // メッシュがまだロードされていない場合（GPUリソース未準備）は保留キューに
            // 登録し、このフレームはスキップして次フレームで再試行します。
            let Some(mesh_instance) = render_mesh_instances.render_mesh_queue_data(*visible_entity) else {
                // メッシュがロードされていない場合には保留
                view_pending_custom_mesh_queues
                    .current_frame
                    .insert((*render_entity, *visible_entity));
                continue;
            };

            // レンダーメッシュアセットを取得。取得できなければスキップ。
            let Some(mesh) = render_meshes.get(mesh_instance.mesh_asset_id()) else {
                continue;
            };

            // ビューキーをベースに、メッシュのトポロジーとインデックスフォーマットに
            // 対応するフラグをパイプラインキーに追加します。
            let mut mesh_key = view_key;
            mesh_key |= MeshPipelineKey::from_primitive_topology_and_strip_index(
                mesh.primitive_topology(),
                mesh.index_format(),
            );

            // パイプラインキャッシュから特殊化パイプラインIDを取得。
            // `SpecializedMeshPipeline::specialize` を内部で呼び、同じキー・レイアウトなら
            // キャッシュ済みの `CachedRenderPipelineId` を返します。
            let pipeline_id = pipelines.specialize(
                &pipeline_cache,
                &custom_draw_pipeline,
                mesh_key,
                &mesh.layout,
            );

            // 特殊化結果を処理。エラー時はログ出力してスキップ。
            let pipeline_id = match pipeline_id {
                Ok(id) => id,
                Err(err) => {
                    error!("{}", err);
                    continue;
                }
            };

            // ------------------------------------------------------------
            // phase item (Stencil3d) を構築してカスタムレンダーフェーズに追加
            // ------------------------------------------------------------
            // すべての描画データがそろったので、`Stencil3d` フェーズアイテムを構築し、
            // `SortedRenderPhase::add_retained` でフェーズに登録します。
            // `add_retained` で登録されたアイテムは、明示的に削除されるまで
            // フレームをまたいで保持されます。
            custom_phase.add_retained(
                Stencil3d {
                    // ソート情報。`TransparentSortingInfo3d::Sorted` はメッシュの中心点を
                    // ワールド空間で取得し、ビューポート変換を適用した位置を保持します。
                    // `recalculate_sort_keys` でこれを `view.rangefinder3d()` と併用し、
                    // カメラからの距離に変換します。
                    sorting_info: TransparentSortingInfo3d::Sorted {
                        mesh_center: pbr::get_mesh_instance_world_from_local(
                            *visible_entity,
                            mesh_instance.current_uniform_index,
                            &render_mesh_instances,
                            maybe_batched_instance_buffers.as_deref(),
                        )
                        .transform_point3(
                            render_meshes
                                .get(mesh_instance.mesh_asset_id())
                                .unwrap()
                                .aabb_center,
                        ),
                        depth_bias: 0.0,
                    },
                    // ソート用の距離。ここでは仮の 0.0 とし、
                    // `sort_phase_system` / `recalculate_sort_keys` で毎フレーム更新されます。
                    distance: FloatOrd(0.0),
                    // メインワールドとレンダーワールドのエンティティペア。
                    // ここでは `(Entity::PLACEHOLDER, *visible_entity)` とし、メインエンティティは
                    // プレースホルダー、レンダーエンティティは可視エンティティを使用します。
                    entity: (Entity::PLACEHOLDER, *visible_entity),
                    // キャッシュされたレンダーパイプラインID。
                    pipeline: pipeline_id,
                    // 描画関数ID（`DrawMesh3dStencil`）。
                    draw_function: draw_custom,
                    // バッチ範囲。1インスタンス描画なので `0..1`。
                    batch_range: 0..1,
                    // 追加インデックス。本サンプルでは使用しないため `None`。
                    extra_index: PhaseItemExtraIndex::None,
                    // メッシュがインデックスバッファを使用しているか。
                    indexed: mesh.indexed(),
                }
            );
        }
    }
}

// ============================================================================
// 補足: Bevy 0.20 における主なAPIと役割
// ============================================================================
//
// - `RenderSystems::QueueMeshes` (bevy_render): メッシュをレンダーフェーズに
//   キューイングするシステムセット。`queue_custom_meshes` はここに登録。
// - `DrawFunctions<P>` (bevy_render::render_phase::draw): 描画関数リソース。
//   `read().id::<T>()` で描画関数IDを取得。
// - `SpecializedMeshPipelines<P>` (bevy_render::render_resource):
//   特殊化パイプラインキャッシュ。`specialize(&cache, pipeline, key, layout)` で
//   `CachedRenderPipelineId` を取得。
// - `PipelineCache` (bevy_render::render_resource): GPUパイプライン作成状態を管理。
// - `RenderAssets<T>` (bevy_render::render_asset): GPUリソース（RenderMesh等）を
//   アセットハンドルキーで保持。
// - `RenderMeshInstances` (bevy_pbr): メッシュインスタンスの変換データを保持。
//   `CpuBuilding` / `GpuBuilding` の2状態を持つ。
// - `BatchedInstanceBuffers<MeshUniform, MeshInputUniform>`:
//   GPUプレプロセッシング時のバッチインスタンスバッファ。
// - `ViewSortedRenderPhases<I>` (bevy_render::render_phase):
//   ビューごとのソート型フェーズ。`get_mut(&retained_view_entity)` で取得。
// - `ViewSortedRenderPhases::get_mut` / `add_retained` / `remove`:
//   フェーズアイテムの取得・登録・削除。
// - `ExtractedView` (bevy_render::view): 抽出済みビュー情報。
//   `retained_view_entity` でビュー固有IDを取得。
// - `RenderVisibleEntities` (bevy_render::view): ビューから見えるエンティティセット。
//   `get::<Mesh3d>()` でメッシュ3Dフィルター付きの可視エンティティを取得。
// - `ViewKeyCache` (bevy_render::camera): ビューから `MeshPipelineKey` をキャッシュ。
// - `DirtySpecializations` (bevy_render::camera): 再特殊化必要エンティティを追跡。
//   `iter_to_dequeue` / `iter_to_queue` で列挙。
// - `PendingQueues` (bevy_render::camera): 未ロードアセットの保留キュー。
//   `PendingCustomMeshQueues` はこれを `Deref`/`DerefMut` でラップ。
// - `prepare_for_new_frame(retained_view_entity)`: 保留キューを新フレーム用に初期化。
// - `With<DrawStencil>` (bevy_ecs::query): マーカーコンポーネントの有無でフィルタ。
// - `Entity::PLACEHOLDER` (bevy_ecs::entity): プレースホルダーエンティティ。
// - `MainEntity` / `MainEntityHashSet` (bevy_render::sync_world):
//   メインワールドエンティティとそのハッシュセット。
// - `FloatOrd` (bevy::math): 全順序比較可能な f32 ラッパー。
// - `TransparentSortingInfo3d` (bevy::core_pipeline::core_3d): 3Dソート用位置情報。
// - `pbr::get_mesh_instance_world_from_local(...)` (bevy::pbr):
//   メッシュインスタンスのローカル→ワールド変換を取得。
// - `MeshPipelineKey::from_primitive_topology_and_strip_index(...)`:
//   トポロジーとストリップフォーマットからパイプラインキーを生成。
// - `PhaseItemExtraIndex::None` (bevy_render::render_phase): 追加インデックスなし。
//
// ============================================================================
// 補足: このファイルを実際にビルドに組み込む場合
// ============================================================================
//
// 1. `src/custom_render_phase.rs` のモジュール宣言を差し替え:
//
//    mod queue_custom_meshes_annotated;   // 追加
//    // mod queue_custom_meshes;          // 削除またはコメントアウト
//
// 2. 同じく `src/custom_render_phase.rs` の `use` 文を差し替え:
//
//    use queue_custom_meshes_annotated::{PendingCustomMeshQueues, queue_custom_meshes;};
//
// 3. 元の `queue_custom_meshes.rs` はディスク上に残しておき、参照用として比較に使ってください.
//
// ============================================================================

```



## custom_draw_system

```rust

use bevy_custom_render_phase_practice::*;

use super::phase_item_annotated::Stencil3d;

// ============================================================================
// custom_draw_system_annotated.rs
// made by nemotron 3.5 super VL
//
// Bevy 0.20 対応。カスタムレンダーフェーズ（ステンシルパス）を描画する
// システム `custom_draw_system` の引数を減らし、処理の意図をわかりやすく
// するための注釈付き実装ファイルです。
//
// このファイルは `src/custom_render_phase/` ディレクトリ内の
// `custom_draw_system.rs` と同じ階層に配置します。元のファイルを
// 直接編集せず、学習・比較用の参考実装として保持します。
//
// 実際にビルドに組み込む場合は、親モジュール
// (`src/custom_render_phase.rs`) に `mod custom_draw_system_annotated;`
// を追加し、必要に応じて `custom_draw_system.rs` と入れ替えてください。
//
// ============================================================================
// 引数削減の手法について
// ============================================================================
//
// Bevy の ECS システム関数では、関数の引数ごとに個別のシステムパラメータ
// (World, Query, Res, RenderContext など) を指定します。引数が増えると
// clippy::too_many_arguments が検知されやすくなり、シグネチャも読みにくく
// なります。
//
// 引数を減らす代表的な手法は `#[derive(SystemParam)]` で関連するパラメータを
// 1 つの構造体にまとめることですが、**Bevy 0.20 ではこの derive マクロが
// `'w: 'static` を要求するため、`ViewQuery<'w, ...>`、`Res<'w, ...>`、
// `RenderContext<'w, 's>` のような借用ライフタイムを持つ型と併用できません。**
//
// 本ファイルでは、Bevy 0.20 で実際に動作する以下の手法を採用しています:
//
//   引数 4 個 (world, view, stencil_phases, ctx) → 引数 3 個 (world, view, ctx)
//
// `stencil_phases: Res<ViewSortedRenderPhases<Stencil3d>>` を関数引数から外し、
// 関数内で `world.resource::<ViewSortedRenderPhases<Stencil3d>>()` により取得
// します。これによりシステムパラメータの数を 1 つ減らせます。
//
// `world: &World` は `SortedRenderPhase::render` がメッシュデータ等の参照に
// 必要なため外せず、`view: ViewQuery<...>` と `mut ctx: RenderContext` は
// Bevy のシステムパラメータとして個別に注入される必要があるため外せません。
//
// ============================================================================

/// ステンシルカスタムレンダーフェーズを描画するシステム。
///
/// メインの不透明パス (`main_opaque_pass_3d`) の後に実行され、
/// カメラごとにステンシルフェーズに登録されたメッシュを描画します。
///
/// 引数は 3 つだけ:
///   1. `world: &World`   - メインワールドへの読み取り専用参照。
///                          `SortedRenderPhase::render` がメッシュデータ等の
///                          参照に使用します。`ViewSortedRenderPhases`
///                          リソースの取得にも使用します。
///   2. `view: ViewQuery<...>` - 現在処理中のビューに紐づくコンポーネント
///                          を取得するクエリ。ビューエンティティ、カメラ、
///                          ビュー情報、レンダーターゲット、解像度オーバーライド
///                          を含みます。
///   3. `mut ctx: RenderContext` - レンダーコマンドエンコーダとレンダーデバイス
///                          へのアクセスを提供するコンテキスト。
///                          `begin_tracked_render_pass` でレンダーパスを開始
///                          するために使用します。
///
/// 元のシグネチャ:
///   pub fn custom_draw_system(
///       world: &World,
///       view: ViewQuery<(...)>,
///       stencil_phases: Res<ViewSortedRenderPhases<Stencil3d>>,
///       mut ctx: RenderContext,
///   )
///
/// から引数を 4 個 → 3 個に削減しました。`stencil_phases` は関数内で
/// `world.resource()` から取得するように変更しています。
pub fn custom_draw_system(
    world: &World,
    view: ViewQuery<(
        &ExtractedCamera,
        &ExtractedView,
        &ViewTarget,
        Option<&MainPassResolutionOverride>,
    )>,
    mut ctx: RenderContext,
) {
    // ---------------------------------------------------------------
    // 1. ビューエンティティとカメラ・ビュー・ターゲット情報の取得
    // ---------------------------------------------------------------
    //
    // view.entity() で、現在処理中のビューエンティティ (Entity) を取得します。
    // ViewQuery は内部で `CurrentView` リソースを参照し、レンダー中の
    // ビューエンティティを返します。このエンティティはレンダーフェーズの
    // 識別子としても使用されます。
    let view_entity = view.entity();

    // ViewQuery::into_inner() でクエリから取得したコンポーネントのタプルを
    // 分解し、各変数に束縛します。
    //
    //   camera:      &ExtractedCamera   - カメラの設定。ビューポート情報などを保持。
    //   extracted_view: &ExtractedView - 抽出済みビュー情報。
    //                                      retained_view_entity (このビューの一意 ID) 等を含む。
    //   target:      &ViewTarget        - このビューに紐づくレンダーターゲット。
    //                                     描画先のテクスチャ情報を持つ。
    //   resolution_override: Option<&MainPassResolutionOverride>
    //                                     - メインパス解像度オーバーライド (オプション)。
    //                                       カメラの解像度を上書きする設定。
    let (camera, extracted_view, target, resolution_override) = view.into_inner();

    // ---------------------------------------------------------------
    // 2. このビューに対応するステンシルフェーズを取得
    // ---------------------------------------------------------------
    //
    // 元の実装では `stencil_phases: Res<ViewSortedRenderPhases<Stencil3d>>` を
    // 関数引数として受け取っていましたが、引数削減のためここでは
    // `world.resource::<ViewSortedRenderPhases<Stencil3d>>()` でリソースを
    // 取得します。
    //
    // `ViewSortedRenderPhases<Stencil3d>` は内部的に
    // `HashMap<RetainedViewEntity, SortedRenderPhase<Stencil3d>>` を持ちます。
    //
    // `extracted_view.retained_view_entity` でこのビューに紐づく
    // `SortedRenderPhase<Stencil3d>` を引きます。
    //
    // 存在しなければ (このビューにステンシル描画対象が登録されていない)
    // 早期リターンし、描画をスキップします。
    let stencil_phases = world.resource::<ViewSortedRenderPhases<Stencil3d>>();
    let Some(stencil_phase) = stencil_phases.get(&extracted_view.retained_view_entity) else {
        return;
    };

    // ---------------------------------------------------------------
    // 3. レンダーパスを開始
    // ---------------------------------------------------------------
    //
    // RenderContext::begin_tracked_render_pass で、WGPU のレンダーパスを
    // 開始し、`TrackedRenderPass` を取得します。
    // 以降、コマンドはこのパス経由で GPU に記録されます。
    //
    // `RenderPassDescriptor` の各フィールド:
    //
    //   label: Some("stencil pass")
    //       - デバッグ用ラベル。プロファイラ等でこのパスを識別する際に使用。
    //
    //   color_attachments: &[Some(target.get_color_attachment())]
    //       - カラーアタッチメント (描画先) のリスト。
    //       このサンプルでは `ViewTarget` のカラーアタッチメントに直接
    //         書き込みます。
    //       カスタムテクスチャに書き込んで、後続パスでカスタムエフェクト
    //         (ポストプロセス等) に使用することも可能です。
    //
    //   depth_stencil_attachment: None
    //       - 深度/ステンシルアタッチメント。
    //       このサンプルでは深度バッファをバインドしないため `None`。
    //       実際のステンシル処理が必要な場合はここに深度テクスチャを指定します。
    //
    //   timestamp_writes: None
    //       - GPU タイムスタンプ書き込み設定。今回は使用しないため `None`。
    //
    //   occlusion_query_set: None
    //       - オクルージョンクエリーセット。今回は使用しないため `None`。
    //
    //   multiview_mask: None
    //       - マルチビュー (VR 等) 用マスク。今回は使用しないため `None`。
    let mut render_pass = ctx.begin_tracked_render_pass(
        RenderPassDescriptor {
            label: Some("stencil pass"),
            color_attachments: &[Some(target.get_color_attachment())],
            depth_stencil_attachment: None,
            timestamp_writes: None,
            occlusion_query_set: None,
            multiview_mask: None,
        }
    );

    // ---------------------------------------------------------------
    // 4. ビューポートの設定
    // ---------------------------------------------------------------
    //
    // カメラのビューポートと解像度オーバーライドから、描画領域 (ビューポート)
    // を計算し、レンダーパスに設定します。
    //
    // `Viewport::from_viewport_and_override` は `Option<Viewport>` を返します。
    // ビューポートが有効な場合のみ `Some` を返すため、`if let` で適用します。
    //
    //   camera.viewport.as_ref():  Option<&Viewport> (カメラのビューポート設定)
    //   resolution_override:      Option<&MainPassResolutionOverride> (解像度上書き)
    if let Some(viewport) = Viewport::from_viewport_and_override(
        camera.viewport.as_ref(),
        resolution_override
    ) {
        render_pass.set_camera_viewport(&viewport);
    }

    // ---------------------------------------------------------------
    // 5. フェーズの描画コマンドを一括実行
    // ---------------------------------------------------------------
    //
    // `SortedRenderPhase::render` で、このフェーズに登録されたすべての
    // `PhaseItem` (`Stencil3d`) の描画コマンドをレンダーパスにエンコードします。
    //
    // 引数:
    //   &mut render_pass - 描画コマンドを記録するレンダーパス。
    //   world            - メインワールド。メッシュデータやマテリアルなど、
    //                      描画に必要なリソースの参照に使用されます。
    //   view_entity      - 現在のビューエンティティ。ビュー固有の状態を
    //                      引数として描画関数に渡す際に使用されます。
    //
    // 戻り値は `Result<(), DrawError>`。エラーがあればログに出力して
    // 続行します (致命的ではないためパニックさせません)。
    if let Err(err) = stencil_phase.render(&mut render_pass, world, view_entity) {
        error!("Error encountered while rendering the stencil phase {err:?}");
    }

    // `render_pass` はここでドロップされ、レンダーパスが終了して
    // コマンドエンコーダにコミットされます。
}

// ============================================================================
// 補足: `#[derive(SystemParam)]` を使う場合 (Bevy 0.20 での制約)
// ============================================================================
//
// Bevy 0.20 では `#[derive(SystemParam)]` が `'w: 'static` を要求するため、
// 以下のようなコードはコンパイルエラーになります:
//
//   #[derive(SystemParam)]
//   struct StencilDrawParams<'w, 's> {
//       view: ViewQuery<'w, 's, (...)>,
//       stencil_phases: Res<'w, ViewSortedRenderPhases<Stencil3d>>,
//       ctx: RenderContext<'w, 's>,
//   }
//
// エラー: lifetime `'w` requires that `'w` must outlive `'static`
//
// このため、Bevy 0.20 では `#[derive(SystemParam)]` で引数をまとめる手法が
// 使えないケースがあります。その場合は、本ファイルのように
// `world.resource::<T>()` でリソースを関数内取得することで引数を 1 つずつ
// 減らす方法を検討してください。
//
// Bevy 0.21 以降や、すべてのフィールドが 'static な型のみで構成される
// 構造体では `#[derive(SystemParam)]` が使用可能です。

```

## wesl
```wesl

//! 頂点位置データを使用してメッシュのステンシルを正しい位置に出力するシェーダー (WESL 規格)
//! [翻訳/解説]: 頂点位置データを使用して正しい位置にステンシルを出力する方法を示すシェーダー
//! Bevy 0.20 では Naga 油処理言語拡張に代わり WESL (WebGPU Extended Shader Language) が正式採用されています。

// bevy_pbr モジュールから必要な関数・変換関数をインポート
// [翻訳/解説]: まず bevy_pbr から必要なものをすべてインポートします。
//               2D シェーダーの場合も非常に似ていますが、bevy_sprite_render からインポートします。
import bevy_pbr::render::{
    mesh_functions,
    view_transformations::position_world_to_clip
};

/// 頂点シェーダーの入力構造体
struct Vertex {
    // インスタンスバッチ処理および GPU 前処理で使用される組み込みインデックス
    // 組み込み変数 (@builtin) のため頂点レイアウトでの定義は不要です
    // [翻訳/解説]: バッチ処理や GPU 前処理を使用する場合に必要となります。組み込み変数のため頂点レイアウトでの定義は不要です。
    @builtin(instance_index) instance_index: u32,

    // 頂点属性レイアウトで location(0) に設定した頂点位置データ
    // [翻訳/解説]: 頂点レイアウトで定義した通り、位置データは location(0) に配置されます。
    @if(VERTEX_POSITIONS_COMPRESSED)
    @location(0) compressed_position: vec4<f32>,
    @else
    @location(0) position: vec3<f32>,
};

/// 頂点シェーダーの出力であり、フラグメントシェーダーの入力となる構造体
// [翻訳/解説]: これは頂点シェーダーの出力であり、フラグメントシェーダーの入力としても使用します。
struct VertexOutput {
    // クリップ空間上の位置 (@builtin(position))
    @builtin(position) clip_position: vec4<f32>,
    // ワールド空間上の位置
    @location(0) world_position: vec4<f32>,
};

@vertex
fn vertex(vertex: Vertex) -> VertexOutput {
    var out: VertexOutput;

    // vertex.instance_index を元にローカルからワールド空間への変換行列を取得します
    // [翻訳/解説]: これは Bevy がワールド位置を計算する方法です。
    //               vertex.instance_index は非常に重要です。特にバッチ処理や GPU 前処理を使用する場合に必須です。
    var world_from_local = mesh_functions::get_world_from_local(vertex.instance_index);

@if(VERTEX_POSITIONS_COMPRESSED) {
    // 頂点位置が圧縮されている場合、メッシュのメタデータを用いて解凍 (Decompress) 処理を行います
    let mesh_metadata = bevy_pbr::render::mesh_functions::get_metadata(vertex.instance_index);
    let vertex_position = bevy_render::utils::decompress_vertex_position(
        vertex.compressed_position,
        mesh_metadata.aabb_center,
        mesh_metadata.aabb_half_extents
    );
}
@else {
    // 圧縮されていない場合、そのままの頂点位置を使用
    let vertex_position = vertex.position;
}

    // ローカル座標からワールド座標へ変換
    out.world_position = mesh_functions::mesh_position_local_to_world(world_from_local, vec4(vertex_position, 1.0));
    // ワールド座標からクリップ空間座標へ変換
    out.clip_position = position_world_to_clip(out.world_position.xyz);
    return out;
}

@fragment
fn fragment(in: VertexOutput) -> @location(0) vec4<f32> {
    // メッシュのステンシル領域を表す赤色 (RGBA: 1.0, 0.0, 0.0, 1.0) を出力
    // [翻訳/解説]: メッシュのステンシルを表す赤色を出力します
    return vec4(1.0, 0.0, 0.0, 1.0);
}

```