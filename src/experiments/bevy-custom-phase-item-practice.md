# bevy-custom-phase-itemの写経
Bevyの公式例[custom phase item]()<br>
の[写経]()<br>
の学習記録

以下の各項目とモジュール分割は個人的な実装<br>
解説はnemotron 3.5 super VLを使用<br>
※weslの解説はgemeni notebookを使用

## custom item

```rust
//! `src/custom_item/custom_item_annotated.rs`
//!
//! Bevy 0.20 対応。`custom_phase_item` 公式サンプルの `src/custom_item.rs` 相当を
//! アノテーション付きで解説したファイル。
//!
//! このファイルは学習・比較用として `src/custom_item/` 配下に配置します。
//! 元のモジュールを直接編集せず、参照用として保持します。
//!
//! 実際にビルドに組み込む場合は、親モジュール宣言を差し替えて
//! 重複定義を避けてください。
//! - `mod custom_item_annotated;` を追加
//! - `mod custom_item;` をコメントアウトまたは削除
//!
//! ============================================================================

use bevy_custom_phase_item_practice::*;

use std::mem::size_of;

/// 【マーカーコンポーネント: `CustomRenderedEntity`】
///
/// メインワールドのエンティティに付与し、カスタムフェーズアイテム描画の対象であることを示します。
///
/// ## 使用 API と役割
///
/// - **`#[derive(Clone, Component)]`** (`bevy_ecs::prelude::Component`):
///   ECS コンポーネントとして登録。エンティティにアタッチ可能にするために必須。
/// - **`#[derive(ExtractComponent)]`** (`bevy_render::extract_component::ExtractComponent`):
///   `ExtractSchedule` 実行時に、メインワールドのこのコンポーネントを
///   レンダーワールドへ自動抽出（同期）します。レンダースレッド側でも
///   `CustomRenderedEntity` を参照できるようになります。
/// - **`#[require(VisibilityClass)]`** (`bevy_camera::visibility::VisibilityClass`):
///   エンティティに `VisibilityClass` コンポーネントを自動付加。
///   Bevy の視界判定（カリング）システムがこのエンティティを「どのカメラから
///   見えるか」で分類するために必要です。
/// - **`#[component(on_add = visibility::add_visibility_class::<CustomRenderedEntity>)]`**:
///   エンティティ追加時に `visibility::add_visibility_class` フックを呼び出し、
///   `VisibilityClass` を初期化します。
/// - **`#[extract_app(RenderApp)]`**:
///   抽出先を `RenderApp`（レンダーワールド）に明示。デフォルトでは `RenderApp`
///   ですが、明示することで意図を明確にします。
///
/// Bevy 0.20 では `#[extract_app]` 属性で抽出先アプリを指定できるようになっています。
#[derive(Clone, Component, ExtractComponent)]
#[require(VisibilityClass)]
#[component(on_add = visibility::add_visibility_class::<CustomRenderedEntity>)]
#[extract_app(RenderApp)]
pub struct CustomRenderedEntity;

/// 【リソース: `PendingCustomPhaseItemQueues`】
///
/// レンダーワールドのリソース。各ビュー（カメラ）ごとの「前フレームにキューされた
/// エンティティ情報」を保持し、フェーズへの重複エンキューや不要エントリの
/// 除去に使用します。
///
/// ## 使用 API と役割
///
/// - **`#[derive(Default, Deref, DerefMut, Resource)]`**:
///   - `Default`: リソース初期化時にデフォルト値で構築。
///   - `Deref` / `DerefMut`: 内部の `PendingQueues` へ透過的にアクセス。
///   - `Resource` (`bevy_ecs::prelude::Resource`): レンダーワールドのリソースとして登録。
/// - **`pub struct PendingCustomPhaseItemQueues(pub PendingQueues)`**:
///   `PendingQueues` (`bevy_render::camera::PendingQueues`) をラップする Newtype パターン。
///   `PendingQueues` は各ビューの「前フレームキュー状態」を管理する Bevy 内部構造体です。
///
/// `init_resource::<PendingCustomPhaseItemQueues>()` によりレンダーワールドに
/// 登録され、`queue_custom_phase_item` システムで参照されます。
#[derive(Default, Deref, DerefMut, Resource)]
pub struct PendingCustomPhaseItemQueues(pub PendingQueues);

/// 【静的頂点データ: `VERTICES`】
///
/// 描画対象の三角形の頂点データ。`Vertex` 構造体の配列として定義し、
/// `CustomPhaseItemBuffers::from_world` から CPU → GPU へアップロードされます。
///
/// Bevy 0.20 では `static` として定義し、バッファ初期化時に参照します。
pub static VERTICES: [Vertex; 3] = [
    Vertex::new(
        Vec3::new(-0.866, -0.5, 0.5),
        Vec3::new(1.0, 0.0, 0.0),
    ),
    Vertex::new(
        Vec3::new(0.866, -0.5, 0.5),
        Vec3::new(0.0, 1.0, 0.0),
    ),
    Vertex::new(
        Vec3::new(0.0, 1.0, 0.5),
        Vec3::new(0.0, 0.0, 1.0),
    ),
];

// ============================================================================
// 補足: このファイルをビルドに組み込む場合
// ============================================================================
//
// 1. `src/custom_item.rs` のモジュール宣言を差し替え:
//
//    mod custom_item_annotated;   // 追加
//    // mod custom_item;          // 削除またはコメントアウト
//
// 2. `use custom_item::...` で参照するパスは、`custom_item_annotated` モジュール経由に
//    読み替えます（再エクスポート構造による）。
//
// 3. 元の `custom_item.rs` はディスク上に残しておき、参照用として比較に使ってください。
//
// ============================================================================
```

## item buffers

```rust
//! `src/custom_item/item_buffers_annotated.rs`
//!
//! Bevy 0.20 対応。`custom_phase_item` 公式サンプルの `src/custom_item/item_buffers.rs` を
//! アノテーション付きで解説したファイル。
//!
//! GPU 頂点バッファ（VBO）とインデックスバッファ（IBO）を保持するリソース
//! `CustomPhaseItemBuffers` と、その初期化システム・`FromWorld` 実装を解説します。
//!
//! ============================================================================

use bevy_custom_phase_item_practice::*;

use crate::custom_item::vertex::Vertex;
use crate::custom_item::{VERTICES};

/// 【GPU バッファリソース: `CustomPhaseItemBuffers`】
///
/// CPU 側で用意した頂点データ・インデックスデータを GPU メモリ（VRAM）へ
/// アップロードした結果を保持するレンダーワールドリソースです。
///
/// ## 使用 API と役割
///
/// - **`#[derive(Resource)]`** (`bevy_ecs::prelude::Resource`):
///   レンダーワールドのリソースとして登録。`RenderCommand` の `Param` (`SRes<Self>`)
///   から描画時に参照可能になります。
/// - **`vertices: RawBufferVec<Vertex>`**:
///   `RawBufferVec<T>` (`bevy_render::render_resource::RawBufferVec`) は Bevy が提供する
///   単純データ向け GPU バッファラッパーです。`T: Pod + Zeroable` を要求し、
///   内部で `wgpu::Buffer` を管理し、`write_buffer` で VRAM へ転送します。
/// - **`indices: RawBufferVec<u32>`**:
///   インデックスバッファ。`u32` は `IndexFormat::Uint32` に対応。
///
/// `RawBufferVec` は `bevy 0.20` で `bevy_render::render_resource` モジュールに
/// 所属します。バッファの作成・書き込み・破棄を RAII で管理します。
#[derive(Resource)]
pub struct CustomPhaseItemBuffers {
    pub vertices: RawBufferVec<Vertex>,
    pub indices: RawBufferVec<u32>,
}

/// 【システム: `prepare_custom_phase_item_buffers`】
///
/// `Render` スケジュールの `RenderSystems::Prepare` セットで実行され、
/// `CustomPhaseItemBuffers` リソースをレンダーワールドに初期化します。
///
/// ## 使用 API と役割
///
/// - **`mut commands: Commands`**:
///   `bevy_ecs::system::Commands`。エンティティ操作やリソース初期化をコマンドとして
///   キューイングし、スケジュール終了時に適用します。
/// - **`commands.init_resource::<CustomPhaseItemBuffers>()`**:
///   リソースが未登録なら `FromWorld::from_world` で構築して挿入。`CustomPhaseItemBuffers`
///   の `FromWorld` 実装（下記）が呼ばれ、`RenderDevice` / `RenderQueue` を使って
///   GPU バッファを作成・転送します。
///
/// Bevy 0.20 では `init_resource` は `FromWorld` または `Default` を使ってリソースを
/// 生成します。`CustomPhaseItemBuffers` は `FromWorld` を実装しているため、
/// こちらが優先されます。
pub fn prepare_custom_phase_item_buffers(mut commands: Commands) {
    commands.init_resource::<CustomPhaseItemBuffers>();
}

/// 【`FromWorld` 実装: `CustomPhaseItemBuffers`】
///
/// レンダーワールドの `World` から `RenderDevice` と `RenderQueue` を取得し、
/// 静的頂点データ `VERTICES` とインデックス `0..3` を GPU バッファへアップロードします。
///
/// ## 使用 API と役割
///
/// - **`world.resource::<RenderDevice>()`** (`bevy_render::renderer::RenderDevice`):
///   GPU デバイスへのアクセスハンドル。バッファ作成に使用。
/// - **`world.resource::<RenderQueue>()`** (`bevy_render::renderer::RenderQueue`):
///   GPU キューへのアクセスハンドル。CPU → GPU 転送コマンドを発行に使用。
/// - **`RawBufferVec::new(BufferUsages::VERTEX)`**:
///   頂点バッファ用途の `RawBufferVec` を生成。`BufferUsages::VERTEX` は
///   `wgpu::BufferUsages::VERTEX` で、頂点バッファとしてバインド可能にします。
/// - **`RawBufferVec::new(BufferUsages::INDEX)`**:
///   インデックスバッファ用途。`BufferUsages::INDEX` は `wgpu::BufferUsages::INDEX`。
/// - **`vbo.push(*vertex)` / `ibo.push(index)`**:
///   CPU 側メモリに頂点・インデックスを追加。まだ GPU 転送は行われません。
/// - **`vbo.write_buffer(render_device, render_queue)`**:
///   CPU メモリの内容を GPU バッファ（VRAM）へ転送。`bevy 0.20` で同期的に
///   転送コマンドをレンダーキューに記録します。
/// - **`ibo.write_buffer(render_device, render_queue)`**:
///   インデックスバッファも同様に転送。
///
/// ## Bevy 0.20 の注意点
///
/// `RenderDevice` / `RenderQueue` は `app.run()` 後（レンダーワールド初期化後）で
/// しか利用できません。そのため `FromWorld` は `sub_app_mut(RenderApp)` 直後の
/// setup 時ではなく、`Render` スケジュール内のシステム（`prepare_custom_phase_item_buffers`）
/// から `init_resource` 経由で呼ばれます。
impl FromWorld for CustomPhaseItemBuffers {
    fn from_world(world: &mut World) -> Self {
        let render_device = world.resource::<RenderDevice>();
        let render_queue = world.resource::<RenderQueue>();

        let mut vbo = RawBufferVec::new(BufferUsages::VERTEX);
        let mut ibo = RawBufferVec::new(BufferUsages::INDEX);

        for vertex in &VERTICES {
            vbo.push(*vertex);
        }
        for index in 0..3 {
            ibo.push(index);
        }

        // VRAM への書き込み転送
        vbo.write_buffer(render_device, render_queue);
        ibo.write_buffer(render_device, render_queue);

        CustomPhaseItemBuffers {
            vertices: vbo,
            indices: ibo,
        }
    }
}

// ============================================================================
// 補足: API 整合性（Bevy 0.20）
// ============================================================================
//
// - `RawBufferVec::write_buffer(&self, render_device: &RenderDevice, render_queue: &RenderQueue)`
//   は `bevy 0.20` の `bevy_render::render_resource::RawBufferVec` に存在します。
// - `BufferUsages::VERTEX` / `BufferUsages::INDEX` は `wgpu::BufferUsages` を
//   `bevy_render::render_resource` から再エクスポートしたものです。
//
// ============================================================================
```

## pipeline 
```rust
//! `src/custom_item/pipeline_annotated.rs`
//!
//! Bevy 0.20 対応。`custom_phase_item` 公式サンプルの `src/custom_item/pipeline.rs` を
//! アノテーション付きで解説したファイル。
//!
//! レンダーパイプライン記述子とバリアントキャッシュを保持する
//! `CustomPhasePipeline` とその `FromWorld` 実装を解説します。
//!
//! ============================================================================

use bevy_custom_phase_item_practice::*;

use crate::custom_item::SHADER_ASSET_PATH;
use crate::custom_item::specializer::CustomPhaseSpecializer;
use crate::custom_item::vertex::Vertex;

/// 【レンダーパイプラインリソース: `CustomPhasePipeline`】
///
/// カスタム描画に使用する `wgpu::RenderPipeline` のベース記述子と、その
/// バリアントキャッシュ（`Variants`）を保持するレンダーワールドリソースです。
///
/// ## 使用 API と役割
///
/// - **`#[derive(Resource)]`** (`bevy_ecs::prelude::Resource`):
///   レンダーワールドリソースとして登録。
/// - **`variants: Variants<RenderPipeline, CustomPhaseSpecializer>`**:
///   `Variants<P, S>` (`bevy_render::render_resource::Variants`) は、
///   同一ベースディスクリプターから複数のバリアント（MSAA サンプル数違いなど）
///   を生成・キャッシュする仕組みです。`Specializer` トレイトを実装した
///   `S`（ここでは `CustomPhaseSpecializer`）を第 2 型パラメータに取ります。
///
/// キューシステムで `pipeline.variants.specialize(&pipeline_cache, CustomPhaseKey(*msaa))`
/// と呼び出すことで、MSAA サンプル数ごとに最適化されたパイプライン ID を
/// 取得できます。
#[derive(Resource)]
pub struct CustomPhasePipeline {
    pub variants: Variants<RenderPipeline, CustomPhaseSpecializer>,
}

/// 【`FromWorld` 実装: `CustomPhasePipeline`】
///
/// レンダーワールド初期化時にシェーダーアセットをロードし、
/// `RenderPipelineDescriptor` のベース記述子と `Variants` を構築します。
///
/// ## 使用 API と役割
///
/// - **`world.resource::<AssetServer>()`**:
///   `bevy_asset::AssetServer`。アセット（シェーダー、テクスチャ、メッシュ等）を
///   非同期ロードするためのエントリポイント。レンダーワールドでも利用可能。
/// - **`asset_server.load("shaders/custom_phase_item_annotated.wesl")`**:
///   WESL（Bevy 0.20 で導入された WGSL ラッパー/マクロ言語）シェーダーをロード。
///   `Handle<Shader>` が返り、パイプラインディスクリプターの `vertex.shader` /
///   `fragment.shader` に設定します。
/// - **`RenderPipelineDescriptor`** (`bevy_render::render_resource::RenderPipelineDescriptor`):
///   `wgpu::RenderPipelineDescriptor` を Bevy ラップした記述子。
///   頂点シェーダー・フラグメントシェーダー・頂点レイアウト・カラーターゲット
///   ・深度ステンシル等を指定します。
/// - **`VertexState`**:
///   頂点ステージの設定。`shader`（シェーダーハンドル）、`buffers`
///   （`VertexBufferLayout` のリスト）、エントリポイント等。
/// - **`VertexBufferLayout`**:
///   頂点バッファのメモリレイアウト。`array_stride`（1 頂点バイト数）、
///   `step_mode`（`Vertex` または `Instance`）、`attributes`（頂点属性リスト）。
/// - **`VertexAttribute`**:
///   頂点属性。`format`（`VertexFormat::Float32x3` 等）、`offset`（バイトオフセット）、
///   `shader_location`（シェーダー側の `@location` と対応）。
/// - **`FragmentState`**:
///   フラグメントステージ。`targets`（`ColorTargetState` のリスト）で出力フォーマット等。
/// - **`ColorTargetState`**:
///   カラー出力ターゲット。`format`（`TextureFormat::Rgba8UnormSrgb` 等）、
///   `blend`、 `write_mask`（`ColorWrites::ALL`）。
/// - **`DepthStencilState`**:
///   深度ステンシル設定。`format`（`CORE_3D_DEPTH_FORMAT`）、
///   `depth_write_enabled`、`depth_compare`、`stencil`、`bias`。
/// - **`Variants::new(CustomPhaseSpecializer, base_descriptor)`**:
///   ベース記述子と特殊化マーカーから `Variants` インスタンスを生成。
///
/// ## Bevy 0.20 のシェーダー形式
///
/// `shaders/custom_phase_item_annotated.wesl` は WESL 形式です。WESL は Bevy 0.20
/// で導入されたシェーダー記述言語で、WGSL をマクロ展開・型安全にラップしたもの。
/// `asset_server.load` で読み込むと、`Handle<Shader>` としてパイプラインに渡せます。
impl FromWorld for CustomPhasePipeline {
    fn from_world(world: &mut World) -> Self {
        let asset_server = world.resource::<AssetServer>();

        let shader = asset_server.load(SHADER_ASSET_PATH);

        let base_descriptor = RenderPipelineDescriptor {
            label: Some("custom render pipeline".into()),
            vertex: VertexState {
                shader: shader.clone(),
                buffers: vec![VertexBufferLayout {
                    array_stride: size_of::<Vertex>() as u64,
                    step_mode: VertexStepMode::Vertex,
                    attributes: vec![
                        VertexAttribute {
                            format: VertexFormat::Float32x3,
                            offset: 0,
                            shader_location: 0,
                        },
                        VertexAttribute {
                            format: VertexFormat::Float32x3,
                            offset: 16,
                            shader_location: 1,
                        },
                    ],
                }],
                ..default()
            },
            fragment: Some(FragmentState {
                shader: shader.clone(),
                targets: vec![Some(ColorTargetState {
                    format: TextureFormat::Rgba8UnormSrgb,
                    blend: None,
                    write_mask: ColorWrites::ALL,
                })],
                ..default()
            }),
            depth_stencil: Some(DepthStencilState {
                format: CORE_3D_DEPTH_FORMAT,
                depth_write_enabled: Some(false),
                depth_compare: Some(CompareFunction::Always),
                stencil: default(),
                bias: default(),
            }),
            ..default()
        };

        let variants = Variants::new(CustomPhaseSpecializer, base_descriptor);

        Self { variants }
    }
}

// ============================================================================
// 補足: 頂点レイアウトとシェーダーの対応
// ============================================================================
//
// 本サンプルの頂点レイアウト（`VertexBufferLayout`）:
//
//   array_stride = 32 (size_of::<Vertex>)
//   step_mode    = Vertex
//   attributes:
//     - location 0: format Float32x3, offset 0   (position)
//     - location 1: format Float32x3, offset 16  (color, pad0 を挿入済み)
//
// シェーダー側 (`custom_phase_item_annotated.wesl`):
//
//   @location(0) position: vec3<f32>   // offset 0, 12 bytes
//   @location(1) color:    vec3<f32>   // offset 16, 12 bytes (pad0 により 16 境界)
//
// `offset: 16` は `position` (12 bytes) + `pad0` (4 bytes) = 16 bytes に相当します。
// `size_of::<Vertex>() = 32` が `array_stride` となり、次の頂点まで 32 バイト進みます。
//
// ============================================================================
```

## queue

```rust
//! `src/custom_item/queue_annotated.rs`
//!
//! Bevy 0.20 対応。`custom_phase_item` 公式サンプルの `src/custom_item/queue.rs` を
//! アノテーション付きで解説したファイル。
//!
//! 可視判定（カリング）済みの `CustomRenderedEntity` を、既存の `Opaque3d` フェーズの
//! ビン（Bin）にエンキュー（登録）する `queue_custom_phase_item` システムと、
//! 関連リソース `PendingCustomPhaseItemQueues` を解説します。
//!
//! ============================================================================

use bevy_custom_phase_item_practice::*;

use crate::custom_item::pipeline::CustomPhasePipeline;
use crate::custom_item::rendering_command::DrawCustomPhaseItemCommands;
use crate::custom_item::CustomRenderedEntity;
use crate::custom_item::PendingCustomPhaseItemQueues;
use crate::custom_item::specializer::CustomPhaseKey;

// ============================================================================
// リソース: PendingCustomPhaseItemQueues
// ============================================================================
//
// ※重複定義の回避のため、本型の定義は `src/custom_item/custom_item.rs`（親モジュール）
// に一本化しています。ここでは `use crate::custom_item::PendingCustomPhaseItemQueues;`
// でインポートして使用します。
//
// 過去に `queue.rs` 内でも同名の構造体を定義していましたが、これは `custom_item::`
// と `custom_item::queue::` の別型として扱われ、`init_resource` で登録した型と
// システムが参照する型が不一致になり、`bevy_ecs` で "Resource does not exist"
// パニックを引き起こす原因となりました（Bevy 0.20 で確認）。
// ============================================================================

/// 【システム: `queue_custom_phase_item`】
///
/// `Render` スケジュールの `RenderSystems::Queue` セットで実行され、
/// 可視判定済みの `CustomRenderedEntity` を `Opaque3d` フェーズのビンへ登録します。
///
/// ## 使用 API と役割（システムパラメータ）
///
/// - **`pipeline_cache: Res<PipelineCache>`**:
///   `bevy_render::render_resource::PipelineCache`。`wgpu::RenderPipeline` のキャッシュ。
///   `specialize` 呼び出し時にパイプラインのコンパイル・キャッシュ参照に使用。
/// - **`mut pipeline: ResMut<CustomPhasePipeline>`**:
///   `CustomPhasePipeline`（`pipeline_annotated.rs` 参照）。`Variants<RenderPipeline, ...>` を
///   保持し、`specialize` で MSAA サンプル数ごとのパイプライン ID を取得。
/// - **`mut opaque_render_phases: ResMut<ViewBinnedRenderPhases<Opaque3d>>`**:
///   `ViewBinnedRenderPhases<Opaque3d>` (`bevy_render::render_phase::ViewBinnedRenderPhases`)。
///   `HashMap<RetainedViewEntity, BinnedRenderPhase<Opaque3d>>` を内部に持ち、
///   ビューごとのビンフェーズを管理。`get_mut` / `add` / `remove` でアイテムを操作。
/// - **`opaque_draw_functions: Res<DrawFunctions<Opaque3d>>`**:
///   `DrawFunctions<Opaque3d>` (`bevy_render::render_phase::draw::DrawFunctions`)。
///   `Opaque3d` フェーズに登録されたドロー関数のコレクション。
///   `.read().id::<DrawCustomPhaseItemCommands>()` でコマンド ID を取得。
/// - **`views: Query<(&ExtractedView, &RenderVisibleEntities, &Msaa)>`**:
///   ビュー（カメラ）エンティティのクエリ。
///   - `ExtractedView` (`bevy_render::view::ExtractedView`): 抽出されたビュー情報。
///     `retained_view_entity` でビュー固有 ID を取得。
///   - `RenderVisibleEntities` (`bevy_render::view::RenderVisibleEntities`):
///     可視判定済みエンティティのセット。`get::<T>()` で特定コンポーネントを持つ
///     エンティティリストを取得。
///   - `Msaa` (`bevy_core_pipeline::Msaa`): MSAA サンプル数。パイプライン特殊化キーに使用。
/// - **`dirty_specializations: Res<DirtySpecializations>`**:
///   `DirtySpecializations` (`bevy_render::camera::DirtySpecializations`)。
///   パイプライン特殊化が変更されたエンティティを追跡。`iter_to_dequeue` /
///   `iter_to_queue` で古い要素の削除と新しい要素の追加を行う。
/// - **`mut pending_custom_phase_item_queues: ResMut<PendingCustomPhaseItemQueues>`**:
///   各ビューの前フレームキュー状態。`prepare_for_new_frame` で今回のフレーム用に初期化。
/// - **`mut mesh_instances_queued_this_iteration_scratch_space: Local<MainEntityHashSet>`**:
///   `Local<MainEntityHashSet>` (`bevy_render::sync_world::MainEntityHashSet`)。
///   システム呼び出し間で状態を保持するスクラッチ領域。重複エンキュー防止に使用。
///
/// ## 処理の流れ
///
/// 1. **コマンド ID 取得**:
///    `opaque_draw_functions.read().id::<DrawCustomPhaseItemCommands>()` で、
///    `Opaque3d` フェーズにおける `DrawCustomPhaseItemCommands` の描画関数 ID を取得。
///
/// 2. **ビューごとに処理**:
///   `views.iter()` で各カメラビューを巡回。`view.retained_view_entity` をキーに
///   `opaque_render_phases` から対応するビンフェーズを取得。
///
/// 3. **可視エンティティの取得**:
///   `view_visible_entities.get::<CustomRenderedEntity>()` で、当該ビューから見て
///   可視な `CustomRenderedEntity` エンティティリストを取得。なければスキップ。
///
/// 4. **フレーム初期化**:
///   `pending_custom_phase_item_queues.prepare_for_new_frame(view.retained_view_entity)` で、
///   今回のフレーム用にキュー状態を初期化。
///
/// 5. **古い要素のデキュー（削除）**:
///   `dirty_specializations.iter_to_dequeue(...)` で、パイプライン特殊化が変更になり
///   再登録が必要な古いビンアイテムを `opaque_phase.remove(main_entity)` で削除。
///
/// 6. **新しい要素のエンキュー（登録）**:
///   `dirty_specializations.iter_to_queue(...)` で、今回新しく登録すべき
///   `(render_entity, main_entity)` ペアを巡回。
///   - `pipeline.variants.specialize(&pipeline_cache, CustomPhaseKey(*msaa))` で
///     MSAA サンプル数ごとのパイプライン ID を取得。
///   - `opaque_phase.add(...)` で `Opaque3d` ビンへ登録。
///     - `Opaque3dBatchSetKey`: ドロー関数 ID、パイプライン ID、マテリアルバイン
///       グループインデックス（None）、ライトマップスラブ（None）、メッシュスラブ
///       （デフォルト）。
///     - `Opaque3dBinKey`: `AssetId::<Mesh>::default().untyped()`（本サンプルでは
///       メッシュアセットを使用しないためデフォルト）。
///     - `(*render_entity, *main_entity)`: レンダーエンティティとメインエンティティ。
///     - `InputUniformIndex::default()`: 入力ユニフォームインデックス（デフォルト）。
///     - `BinnedRenderPhaseType::NonMesh`: Bevy 標準のメッシュ前処理（GPU プリプロセッ
///      シング等）をスキップ。独自バッファを使用するため必須。
///
/// ## Bevy 0.20 における注意点
///
/// - `BinnedRenderPhaseType::NonMesh` は Bevy 標準メッシュ処理をスキップするマーカー。
///   独自頂点バッファ・インデックスバッファを使用するサンプルではこれを指定し、
///   メッシュアセット依存の前処理を回避します。
/// - `AssetId::<Mesh>::default().untyped()` は、メッシュアセットを使わない場合の
///   プレースホルダーとして使用。
/// - `DirtySpecializations::iter_to_dequeue` / `iter_to_queue` は `bevy 0.20` で
///   `bevy_render::camera::DirtySpecializations` に提供されるメソッド。
pub fn queue_custom_phase_item(
    pipeline_cache: Res<PipelineCache>,
    mut pipeline: ResMut<CustomPhasePipeline>,
    mut opaque_render_phases: ResMut<ViewBinnedRenderPhases<Opaque3d>>,
    opaque_draw_functions: Res<DrawFunctions<Opaque3d>>,
    views: Query<(&ExtractedView, &RenderVisibleEntities, &Msaa)>,
    dirty_specializations: Res<DirtySpecializations>,
    mut pending_custom_phase_item_queues: ResMut<PendingCustomPhaseItemQueues>,
    mut mesh_instances_queued_this_iteration_scratch_space: Local<MainEntityHashSet>,
) {
    // コマンドID取得
    let draw_custom_phase_item =
        opaque_draw_functions.read().id::<DrawCustomPhaseItemCommands>();

    for (view, view_visible_entities, msaa) in views.iter() {
        let Some(opaque_phase) =
            opaque_render_phases.get_mut(&view.retained_view_entity) else {
                continue;
            };

        let Some(render_visible_mesh_entities) =
            view_visible_entities.get::<CustomRenderedEntity>() else {
                continue;
            };

        let view_pending_custom_phase_item_queues =
            pending_custom_phase_item_queues.prepare_for_new_frame(view.retained_view_entity);

        // 再特殊化が必要な古い要素をデキュー
        for &main_entity in dirty_specializations
            .iter_to_dequeue(view.retained_view_entity, render_visible_mesh_entities)
        {
            opaque_phase.remove(main_entity);
        }

        // 対象エンティティを巡回してエンキュー
        for (render_entity, main_entity) in dirty_specializations.iter_to_queue(
            view.retained_view_entity,
            render_visible_mesh_entities,
            &view_pending_custom_phase_item_queues.prev_frame,
            &mut mesh_instances_queued_this_iteration_scratch_space,
        ) {
            // パイプラインの特殊化（MSAA サンプル数に応じたキャッシュ検索）
            let Ok(pipeline_id) =
                pipeline.variants.specialize(&pipeline_cache, CustomPhaseKey(*msaa))
            else {
                continue;
            };

            // Opaque3d フェーズのビンに NonMesh タイプとして登録
            // Bevy 標準メッシュ前処理をスキップ
            opaque_phase.add(
                Opaque3dBatchSetKey {
                    draw_function: draw_custom_phase_item,
                    pipeline: pipeline_id,
                    material_bind_group_index: None,
                    lightmap_slab: None,
                    slabs: MeshSlabs::default(),
                },
                Opaque3dBinKey {
                    asset_id: AssetId::<Mesh>::default().untyped(),
                },
                (*render_entity, *main_entity),
                InputUniformIndex::default(),
                BinnedRenderPhaseType::NonMesh,
            );
        }
    }
}

// ============================================================================
// 補足: Opaque3dBatchSetKey / Opaque3dBinKey のフィールド意味
// ============================================================================
//
// - `draw_function`: `DrawFunctions<Opaque3d>` 内での関数ID。描画時に呼ばれるコマンド。
// - `pipeline`: `Variants::specialize` で取得したパイプラインID。
// - `material_bind_group_index`: マテリアルバインドグループ。None でマテリアル未使用。
// - `lightmap_slab`: ライトマップスラブ。None で未使用。
// - `slabs`: `MeshSlabs`。メッシュスラブ管理。default() で空。
// - `asset_id`: メッシュアセットID。default().untyped() で未指定。
// - `BinnedRenderPhaseType::NonMesh`: メッシュ前処理スキップフラグ。
//
// ============================================================================
```

## rendering command
```rust
//! `src/custom_item/rendering_command_annotated.rs`
//!
//! Bevy 0.20 対応。`custom_phase_item` 公式サンプルの `src/custom_item/rendering_command.rs` を
//! アノテーション付きで解説したファイル。
//!
//! GPU 描画パス内で実際のバッファバインドとドローコールを発行するレンダリングコマンド
//! `DrawCustomPhaseItem` と、パイプライン設定とドローを組み合わせたタプル
//! `DrawCustomPhaseItemCommands` を解説します。
//!
//! ============================================================================

use bevy_custom_phase_item_practice::*;

use crate::custom_item::item_buffers::CustomPhaseItemBuffers;

/// 【レンダリングコマンド: `DrawCustomPhaseItem`】
///
/// GPU 描画パス（`TrackedRenderPass`）内で実際のバッファバインドとドローコールを
/// 発行する低レベルコマンド。`RenderCommand<P>` トレイトを実装します。
///
/// `Opaque3d` フェーズに登録され、各ビンアイテムの描画時に呼ばれます。
///
/// ## 使用 API と役割
///
/// - **`impl<P> RenderCommand<P> for DrawCustomPhaseItem where P: PhaseItem`**:
///   `bevy_render::render_phase::RenderCommand<P>` トレイトを実装。
///   `P: PhaseItem` の制約により、任意のフェーズアイテム型（ここでは
///   `Opaque3d` の `BinnedPhaseItem`）に対して動作します。
/// - **`type Param = SRes<CustomPhaseItemBuffers>`**:
///   描画時に必要なシステムパラメータ。`SRes<T>` は
///   `bevy_ecs::system::lifetimeless::SRes`（ライフタイムレスな `Res<T>`）。
///   レンダリングスレッドで安全にリソース参照を取得できます。
/// - **`type ViewQuery = ()`**:
///   ビュー（カメラ）コンポーネントクエリ。今回はビューごとのデータが不要なため
///   空タプル `()` とします。
/// - **`type ItemQuery = ()`**:
///   描画対象エンティティのコンポーネントクエリ。今回は個別エンティティデータが
///   不要なため空タプル `()` とします。
///
/// ## `fn render` メソッド
///
/// 実際の `wgpu` コマンドを記録するコアメソッドです。
///
/// - **`SystemParamItem<'w, '_, Self::Param>`**:
///   `Param` で要求したリソースの実行時インスタンス。`into_inner()` で
///   内部の `&CustomPhaseItemBuffers` 参照を取り出します。
/// - **`TrackedRenderPass<'w>`**:
///   `bevy_render::render_phase::TrackedRenderPass`。`wgpu::RenderPass` を Bevy が
///   ラップしたもので、`set_vertex_buffer` / `set_index_buffer` / `draw_indexed`
///   等の `wgpu` コマンドを記録します。
/// - **`pass.set_vertex_buffer(0, buffer.slice(..))`**:
///   スロット 0 に頂点バッファをバインド。`RawBufferVec::buffer()` で
///   `&wgpu::Buffer` を取得し、`.slice(..)` で全範囲を指定。
/// - **`pass.set_index_buffer(buffer.slice(..), IndexFormat::Uint32)`**:
///   インデックスバッファをバインド。フォーマットは `Uint32`（`u32` インデックス）。
/// - **`pass.draw_indexed(0..3, 0, 0..1)`**:
///   インデックス描画。インデックス範囲 `0..3`（3 インデックス）、
///   ベース頂点 `0`、インスタンス範囲 `0..1`（1 インスタンス）。
/// - **`RenderCommandResult::Success`**:
///   描画成功を返し、フェーズシステムに処理継続を通知します。
///
/// ## Bevy 0.20 の注意点
///
/// `RenderCommand<P>` は `bevy_render::render_phase::RenderCommand` トレイトで、
/// `render_phase` モジュールに所属します。`P: PhaseItem` 制約により、
/// `Opaque3d` などのビン型フェーズアイテムに適用可能です。
pub struct DrawCustomPhaseItem;

impl<P> RenderCommand<P> for DrawCustomPhaseItem
where
    P: PhaseItem,
{
    type Param = SRes<CustomPhaseItemBuffers>;

    type ViewQuery = ();

    type ItemQuery = ();

    fn render<'w>(
        _item: &P,
        _view: ROQueryItem<'w, '_, Self::ViewQuery>,
        _entity: Option<ROQueryItem<'w, '_, Self::ItemQuery>>,
        custom_phase_item_buffers: SystemParamItem<'w, '_, Self::Param>,
        pass: &mut TrackedRenderPass<'w>,
    ) -> RenderCommandResult {
        // SystemParamItem から内部リソース参照を取り出す
        let custom_phase_item_buffers = custom_phase_item_buffers.into_inner();

        // 1. スロット 0 に頂点バッファをバインド
        pass.set_vertex_buffer(
            0,
            custom_phase_item_buffers
                .vertices
                .buffer()
                .unwrap()
                .slice(..),
        );

        // 2. インデックスバッファをバインド（フォーマット: Uint32）
        pass.set_index_buffer(
            custom_phase_item_buffers
                .indices
                .buffer()
                .unwrap()
                .slice(..),
            IndexFormat::Uint32,
        );

        // 3. インデックス描画を実行（0～3 の 3 インデックス、1 インスタンス）
        pass.draw_indexed(0..3, 0, 0..1);

        RenderCommandResult::Success
    }
}

/// 【タプルレンダーコマンド: `DrawCustomPhaseItemCommands`】
///
/// レンダーパイプライン設定（`SetItemPipeline`）と、自作バッファバインド＆描画
///（`DrawCustomPhaseItem`）を順次実行するタプル型です。
///
/// ## 使用 API と役割
///
/// - **`SetItemPipeline`** (`bevy_render::render_phase::SetItemPipeline`):
///   描画前にパイプラインをバインドする組み込みレンダリングコマンド。
///   キューシステムで取得したパイプライン ID に基づいて `wgpu::RenderPipeline` を
///   `RenderPass` に設定します。
/// - **`DrawCustomPhaseItem`**:
///   上記で解説した自作のバッファバインド＋ドローコマンド。
///
/// タプル `(SetItemPipeline, DrawCustomPhaseItem)` は `RenderCommand` トレイトを
/// 自動実装し、2 つのコマンドを順次実行します。`add_render_command::<Opaque3d, DrawCustomPhaseItemCommands>()`
/// で `Opaque3d` フェーズに登録します。
pub type DrawCustomPhaseItemCommands = (SetItemPipeline, DrawCustomPhaseItem);

// ============================================================================
// 補足: RenderCommand トレイトの型パラメータ
// ============================================================================
//
// - `P: PhaseItem`: フェーズアイテム型。`Opaque3d` は `PhaseItem` を実装。
// - `SystemParamItem<P>`: `SRes<T>` 等のライフタイムレスパラメータの実行時展開。
// - `ROQueryItem<'w, '_, Q>`: 読み取り専用クエリアイテム。`Q = ()` の場合は単位型。
//
// ============================================================================
```

## specializer
```rust 
//! `src/custom_item/specializer_annotated.rs`
//!
//! Bevy 0.20 対応。`custom_phase_item` 公式サンプルの `src/custom_item/specializer.rs` を
//! アノテーション付きで解説したファイル。
//!
//! レンダーパイプラインのバリアント特殊化（MSAA サンプル数によるパイプライン
/// キャッシュ分岐）を担当する `CustomPhaseSpecializer` と `CustomPhaseKey` を解説します。
//!
//! ============================================================================

use bevy_custom_phase_item_practice::*;

/// 【特殊化マーカー: `CustomPhaseSpecializer`】
///
/// `Variants<RenderPipeline, CustomPhaseSpecializer>` の特殊化ロジックを担当する
/// マーカー構造体です。パイプラインの「バリアント（変種）」を生成する際の
/// 設定変更を定義します。
///
/// ## 使用 API と役割
///
/// - **`impl Specializer<RenderPipeline> for CustomPhaseSpecializer`**:
///   `bevy_render::render_resource::Specializer<P>` トレイトを実装。
///   パイプラインディスクリプターを特殊化キーに基づいて変更し、
///   キャッシュ可能な `Canonical<Key>` を返します。
///
/// `Specializer` トレイトはレンダーパイプラインのバリアントシステムの中核で、
/// 同一シェーダー・同一ディスクリプターでも「MSAA サンプル数が異なる」などの
/// 理由で別々の `wgpu::RenderPipeline` としてキャッシュしたい場合に使用します。
pub struct CustomPhaseSpecializer;

/// 【特殊化キー: `CustomPhaseKey`】
///
/// パイプライン特殊化のキー。MSAA サンプル数を保持し、それに応じて
/// パイプラインのマルチサンプリング設定を変更します。
///
/// ## 使用 API と役割
///
/// - **`#[derive(Copy, Clone, PartialEq, Eq, Hash)]`**:
///   キーは `HashMap` ライクなバリアントキャッシュで使用されるため、
///   `Eq` + `Hash` が必須。`Copy` + `Clone` により値渡しが可能。
/// - **`#[derive(SpecializerKey)]`** (`bevy_render::render_resource::SpecializerKey`):
///   `bevy 0.20` で導入された派生マクロ。`Specializer` トレイトのキーとして
///   使用可能にするためのマーカー trait を自動実装します。
/// - **`pub struct CustomPhaseKey(pub Msaa)`**:
///   `Msaa` (`bevy_core_pipeline::Msaa`) はマルチサンプルアンチエイリアシングの
///   サンプル数設定（4x, 8x など）を保持するリソース/構造体です。
///
/// `CustomPhaseKey(*msaa)` とおり、キューシステムから `Msaa` のサンプル数を
/// 渡すことで、サンプル数ごとに異なるパイプラインバリアントを生成できます。
#[derive(Copy, Clone, PartialEq, Eq, Hash, SpecializerKey)]
pub struct CustomPhaseKey(pub Msaa);

/// 【`Specializer<RenderPipeline>` 実装】
///
/// `specialize` メソッドでパイプラインディスクリプターを変更し、
///  multisample.count をキーの MSAA サンプル数に設定します。
///
/// ## 使用 API と役割
///
/// - **`type Key = CustomPhaseKey`**:
///   この特殊化で使用するキー型を指定。
/// - **`fn specialize(&self, key: Self::Key, descriptor: &mut RenderPipelineDescriptor) -> Result<Canonical<Self::Key>, BevyError>`**:
///   - `key`: 特殊化キー（`CustomPhaseKey(Msaa)`）。
///   - `descriptor`: 変更対象の `RenderPipelineDescriptor`。ベース記述子をコピーしたもの。
///   - 戻り値 `Result<Canonical<Self::Key>, BevyError>`: 特殊化成功時に `Canonical<Key>` を返す。
///     `Canonical` は「正規化されたキー」で、キャッシュエントリのキーとして使用。
///
/// ここでは `descriptor.multisample.count = key.0.samples()` として、
/// MSAA サンプル数だけを変更し、それ以外はベース記述子のままにします。
impl Specializer<RenderPipeline> for CustomPhaseSpecializer {
    type Key = CustomPhaseKey;

    fn specialize(
        &self,
        key: Self::Key,
        descriptor: &mut RenderPipelineDescriptor,
    ) -> Result<Canonical<Self::Key>, BevyError> {
        descriptor.multisample.count = key.0.samples();
        Ok(key)
    }
}

// ============================================================================
// 補足: Bevy 0.20 における Specializer API の変更点
// ============================================================================
//
// - `SpecializerKey` は `bevy 0.20` で派生マクロとして導入されました。以前は
//   手動実装が必要だった場合があります。
// - `Specializer::<P>::specialize` の戻り値は `Result<Canonical<Self::Key>, BevyError>`。
//   エラー時はパイプライン生成をスキップできます（キューシステムで
//   `let Ok(pipeline_id) = ... else { continue; }` と処理）。
//
// ============================================================================
```

## wesl
```wesl
//! `custom_phase_item_annotated.wesl`
//!
//! `custom_phase_item.rs` 用のWESL (WGSL) シェーダー。
//! クリップ空間座標の直列出力と頂点カラーのパススルー処理を行います。
//! 
//! annotated by gemini

/// 頂点バッファレイアウトと位置指定を一致させた入力構造体
struct Vertex {
    /// location(0): Vec3 position (12bytes)
    @location(0) position: vec3<f32>,
    /// location(1): Vec3 color (12bytes, offset 16)
    @location(1) color: vec3<f32>,
};

/// 頂点シェーダーからフラグメントシェーダーへの出力インターフェース
struct VertexOutput {
    /// GPU標準組み込み変数: クリップ空間位置
    @builtin(position) clip_position: vec4<f32>,
    /// フラグメントへ渡す補間頂点カラー
    @location(0) color: vec3<f32>,
};

/// 【頂点シェーダー: vertex】
/// MVP行列変換を行わず、頂点位置をそのままクリップ空間座標として出力するシンプルな頂点シェーダー。
@vertex
fn vertex(vertex: Vertex) -> VertexOutput {
    var vertex_output: VertexOutput;
    // position.xyz をそのままクリップ座標 (w=1.0) に適用
    vertex_output.clip_position = vec4(vertex.position.xyz, 1.0);
    vertex_output.color = vertex.color;
    return vertex_output;
}

/// 【フラグメントシェーダー: fragment】
/// 補間された頂点カラーを受け取り、アルファ値 1.0 の RGBA カラーを出力する。
@fragment
fn fragment(vertex_output: VertexOutput) -> @location(0) vec4<f32> {
    return vec4(vertex_output.color, 1.0);
}
```