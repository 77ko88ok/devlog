# bevy-specialized-mesh-pipelineの写経
Bevyの公式例[specialized mesh pipeline]()<br>
の[写経]()<br>
の学習記録

以下の各項目とモジュール分割は個人的な実装<br>
解説はnemotron 3.5 super VLを使用<br>
※weslの解説はgemeni notebookを使用

# custom_mesh

```rust
use bevy_specialized_mesh_pipeline_practice::*;

use crate::specializedmesh::pipeline::{
    CustomMeshPipeline,
};
use crate::specializedmesh::queue::{
    PendingCustomMeshQueues,
    queue_custom_mesh_pipeline,
};
use crate::specializedmesh::DrawSpecializedPipelineCommands;
use crate::specializedmesh::pipeline::init_custom_mesh_pipeline;


// annotated by Nemotron 3.5 super VL
// ============================================================================
// custom_mesh_annotated.rs
// Bevy 0.20 対応。specialized mesh パイプラインの登録エントリーポイント
//
// このファイルは `src/specializedmesh/custom_mesh.rs` と同じ階層に配置します。
// 元のファイルを直接編集せず、学習・比較用の参考実装として保持します。
//
// 実際にビルドに組み込む場合は、親モジュール (`src/specializedmesh.rs`) に
// `mod custom_mesh_annotated;` を追加し、`mod custom_mesh;` を削除（またはコメントアウト）して
// 重複定義を避けてください。また、`DrawSpecializedPipelineCommands` や
// `SHADER_ASSET_PATH` は `src/specializedmesh.rs` で定義されているため、
// annotated 側でも同等の定義が必要になります（ここでは元ファイルから `use` しています）。
//
// ============================================================================

/// ----------------------------------------------------------------------------
/// 概要
///
/// このモジュールは、カスタムメッシュを Bevy のレンダーパイプラインに
/// 組み込むためのエントリーポイントです。
///
/// 主な役割:
///   1. `CustomRenderedEntity` コンポーネントの定義（メインワールド → レンダーワールドへ抽出）
///   2. `CustomRenderedMeshPipelinePlugin` によるレンダーアプリへのリソース・システム・描画コマンド登録
///
/// Bevy のレンダーアーキテクチャでは、メインワールド（ゲームロジック）と
/// レンダーワールド（GPU描画）は分離されており、毎フレーム `ExtractSchedule`
/// によりメインワールドの変更がレンダーワールドへコピーされます。
/// このモジュールは、その橋渡しとレンダー側の初期設定を担います。
/// ----------------------------------------------------------------------------

/// ----------------------------------------------------------------------------
/// `CustomRenderedEntity` コンポーネント
///
/// カスタムメッシュパイプラインで描画対象となるエンティティに付与するマーカーコンポーネント。
/// このコンポーネントを持つエンティティのみが、レンダーワールドに抽出され、
/// `Opaque3d` フェーズに登録されます。
///
/// Bevy 0.20 における抽出（Extraction）の変更点:
///   抽出はもはやメインワールド/レンダーワールドに限定されず、任意のワールド間で行えます。
///   したがって `ExtractComponent` をderiveする際、`#[extract_app(RenderApp)]` で
///   抽出先のサブアプリを明示する必要があります。
/// ----------------------------------------------------------------------------
#[derive(Clone, Component, ExtractComponent)]
#[require(VisibilityClass)]
#[component(on_add = visibility::add_visibility_class::<CustomRenderedEntity>)]
#[extract_app(RenderApp)]
pub struct CustomRenderedEntity;

/// `#[derive(Clone, Component, ExtractComponent)]`
///   - `Component`: ECS のコンポーネントとして登録。Bevy のクエリやシステムパラメータで扱えるようにする。
///   - `ExtractComponent`: `ExtractSchedule` 実行時にメインワールドからレンダーワールドへ自動コピーされる。
///     `ExtractComponent` トレイトは `bevy_render::extract_component` に定義され、
///     内部的に `SyncToRenderWorld` マーカーを付与したエンティティをレンダーワールドへ複製する。
///   - `Clone`: 抽出時にワールド間で値を複製するために必要。
///
/// `#[require(VisibilityClass)]`
///   - エンティティに `CustomRenderedEntity` が追加されたとき、`VisibilityClass` も自動的に追加される。
///   - `VisibilityClass` は `bevy::core_pipeline::core_3d::Opaque3d` などのレンダーフェーズと
///     可視性判定で使われる。Bevy 0.20 では可視性システムとの連携に必須。
///
/// `#[component(on_add = visibility::add_visibility_class::<CustomRenderedEntity>)]`
///   - コンポーネント追加時のコールバック。`add_visibility_class` は該当エンティティに
///     適切な可視性クラスを設定し、カメラによる可視性判定（`RenderVisibleEntities`）に参加させる。
///
/// `#[extract_app(RenderApp)]`
///   - Bevy 0.20 の変更点。抽出先を `RenderApp` サブアプリに明示。
///   - 0.19 までは暗黙的にレンダーワールドへ抽出されたが、0.20 では `extract_app` で指定必須。
///     複数のサブアプリへ抽出する場合は `#[extract_app(RenderApp, AudioApp)]` と列挙可能。


/// ----------------------------------------------------------------------------
/// `CustomRenderedMeshPipelinePlugin` プラグイン構造体
///
/// `App` および `RenderApp` に対し、カスタムメッシュパイプラインに必要な
/// リソース、レンダーコマンド、システムを登録する。
///
/// プラグインは `build(&self, app: &mut App)` を実装し、
/// `add_plugins` でアプリケーションに組み込まれる。
/// ----------------------------------------------------------------------------
pub struct CustomRenderedMeshPipelinePlugin;

impl Plugin for CustomRenderedMeshPipelinePlugin {

    fn build(&self, app: &mut App) {

        // --- メインワールド側の登録 ---------------------------------------

        // `ExtractComponentPlugin::<CustomRenderedEntity>::default()`
        //   - `ExtractComponent` をderiveしたコンポーネントを、ExtractSchedule で
        //     メインワールド → レンダーワールドへ抽出する仕組みを有効化する。
        //   - 内部的に `SyncToRenderWorld` を処理するシステムを登録する。
        app.add_plugins(
            ExtractComponentPlugin::<CustomRenderedEntity>::default()
        );

        // --- レンダーワールド（RenderApp）側の登録 ------------------------

        // `app.get_sub_app_mut(RenderApp)`
        //   - Bevy はメインアプリとは別に `RenderApp` というサブアプリを持ち、
        //     ここでレンダー専用のリソース・システムを管理する。
        //   - `get_sub_app_mut` で可変参照を取得し、レンダーアプリにリソースやシステムを追加する。
        let Some(render_app) = app.get_sub_app_mut(RenderApp) else {
            return;
        };

        render_app
        // キャッシュリソースの初期化
        .init_resource::<SpecializedMeshPipelines<CustomMeshPipeline>>()

        // 並列キュー管理リソースの初期化
        .init_resource::<PendingCustomMeshQueues>()

        // 描画コマンドを Opaque3d フェーズに登録
        .add_render_command::<Opaque3d, DrawSpecializedPipelineCommands>()

        // --- RenderStartup システム ---------------------------------------

        // `.add_systems(RenderStartup, init_custom_mesh_pipeline.after(MeshPipelineSystems))`
        //   - `RenderStartup`: レンダーアプリの初期化時に一度だけ実行されるスケジュール。
        //   - `init_custom_mesh_pipeline`: `CustomMeshPipeline` リソースを生成し挿入する。
        //   - `.after(MeshPipelineSystems)`: Bevy 標準の `MeshPipeline` が初期化された後に
        //     実行されるよう順序を指定（`MeshPipeline` への依存を解決）。
        //   - Bevy 0.20 ではレンダースケジュールのセット間順序が `chain_weak` に緩和されたが、
        //     明示的な依存関係（`after`）は依然として有効。
        .add_systems(
            RenderStartup,
            init_custom_mesh_pipeline.after(MeshPipelineSystems)
        )


        // --- Render システム（毎フレーム）---------------------------------

        // `.add_systems(Render, queue_custom_mesh_pipeline.in_set(RenderSystems::Queue))`
        //   - `Render`: レンダーワールドの毎フレーム実行スケジュール。
        //   - `queue_custom_mesh_pipeline`: 可視エンティティを走査し、Opaque3d フェーズに
        //     メッシュアイテムを登録するキューイングシステム。
        //   - `.in_set(RenderSystems::Queue)`: `RenderSystems::Queue` セットに所属。
        //     このセットは「何を描画するか（フェーズアイテムの登録）」を決定する段階。
        //   - Bevy 0.20 では Render スケジュール内のセット順序が弱順序化されたため、
        //     データアクセスが競合しない限り隣接セット間で並列実行されうる。
        //     ただし `Commands` 等の同期ポイントや排他システムは従来通り順序が保証される。
        .add_systems(
            Render,
            queue_custom_mesh_pipeline.in_set(
                RenderSystems::Queue
            ),
        );

    }

}

// ============================================================================
// 補足: Bevy 0.20 における主なAPIと役割
// ============================================================================
//
// - `Plugin` (bevy_ecs::plugin): アプリケーションへの拡張登録インターフェイス。
//   `build(&self, app: &mut App)` を実装する。
// - `ExtractComponent` (bevy_render::extract_component::ExtractComponent):
//   メインワールドのコンポーネントをレンダーワールドへ自動抽出するderiveマクロ。
//   0.20 では `#[extract_app(TargetApp)]` で抽出先を指定必須。
// - `ExtractComponentPlugin<T>` (bevy_render::extract_component):
//   `ExtractComponent` をderiveした型 T の抽出処理を有効化するプラグイン。
// - `RenderApp` (bevy_render::render_app): レンダー専用のサブアプリ。
//   レンダーリソース・システムはここに登録する。
// - `SpecializedMeshPipelines<P>` (bevy_render::render_resource):
//   メッシュパイプラインの特殊化結果をキャッシュするリソース。
//   パイプラインキー（MeshPipelineKeyなど）ごとに RenderPipeline を生成・再利用。
// - `PendingQueues` (bevy_render::camera):
//   ビューごとの「前フレーム・今回フレーム」のキュー情報を管理する構造体。
//   ここでは `PendingCustomMeshQueues(pub PendingQueues)` でラップ。
// - `add_render_command::<Phase, DrawCommand>()` (bevy_render::render_phase):
//   指定フェーズ（Opaque3dなど）にカスタム描画コマンドを登録。
//   実際のGPU描画命令は `Draw` トレイト実装に委ねられる。
// - `RenderStartup` / `Render` (bevy_render):
//   レンダーアプリのスケジュール。前者は初期化1回、後者は毎フレーム。
// - `RenderSystems::Queue` (bevy_render):
//   フェーズアイテムをレンダーフェーズに登録するシステムセット。
// - `DrawSpecializedPipelineCommands`:
//   `src/specializedmesh.rs` で定義された描画コマンドのタプル。
//   (SetItemPipeline, SetMeshViewBindGroup<0>, SetMeshViewEmptyBindGroup<1>,
//    SetMeshBindGroup<2>, DrawMesh) の組み合わせ。
// - `VisibilityClass`, `visibility::add_visibility_class::<T>()`:
//   可視性クラス。エンティティがどのカメラから見えるかを判定する際に使用。
//
// ============================================================================
// 補足: このファイルを実際にビルドに組み込む場合
// ============================================================================
//
// 1. `src/specializedmesh.rs` のモジュール宣言を差し替え:
//
//    mod custom_mesh_annotated;   // 追加
//    // mod custom_mesh;           // 削除またはコメントアウト
//
// 2. `use custom_mesh::{...}` は `use custom_mesh_annotated::{...}` に差し替えます。
//
// 3. 元の `custom_mesh.rs` はディスク上に残しておき、参照用として比較に使ってください。
//
// ============================================================================

```

## queue
```rust
use bevy_specialized_mesh_pipeline_practice::*;

use crate::specializedmesh::pipeline::CustomMeshPipeline;
use crate::specializedmesh::custom_mesh::CustomRenderedEntity;
use crate::specializedmesh::DrawSpecializedPipelineCommands;


// annotated by Nemotron 3.5 super VL
// ============================================================================
// queue_annotated.rs
// Bevy 0.20 対応。特殊化メッシュパイプラインのキューイングシステム
//
// このファイルは `src/specializedmesh/queue.rs` と同じ階層に配置します。
// 元のファイルを直接編集せず、学習・比較用の参考実装として保持します。
//
// 実際にビルドに組み込む場合は、親モジュール (`src/specializedmesh.rs`) に
// `mod queue_annotated;` を追加し、`mod queue;` を削除（またはコメントアウト）して
// 重複定義を避けてください。また `DrawSpecializedPipelineCommands` は
// `src/specializedmesh.rs` で定義されているため、annotated 側でも
// `use crate::specializedmesh::DrawSpecializedPipelineCommands;` で参照しています。
//
// ============================================================================

/// ----------------------------------------------------------------------------
/// 概要
///
/// このモジュールは、毎フレームレンダーフェーズ（`Opaque3d`）に
/// カスタムメッシュアイテムを登録する「キューイング」処理を担います。
///
/// Bevy のレンダーパイプラインでは、大きく分けて以下の流れで描画が行われます:
///   1. Extract: メインワールド → レンダーワールドへデータをコピー
///  2. Prepare/Queue: レンダーデータを整理し、「何を描くか」をレンダーフェーズに登録
///   3. Render: 登録されたフェーズアイテムをGPUに発行
///
/// 本モジュールはステップ2（Queue）に相当し、以下を行います:
///   1. カメラごとの可視エンティティ (`CustomRenderedEntity`) を走査
///  2. 前フレームとの差分（dirty specializations）に基づき、不要なアイテムをフェーズから削除
///   3. 新規・変更のあるメッシュについて、パイプラインを特殊化し `Opaque3dBatchSetKey` /
///     `Opaque3dBinKey` とともにフェーズに追加（バッチング・MDI対応）
///
/// ----------------------------------------------------------------------------


/// ----------------------------------------------------------------------------
/// `PendingCustomMeshQueues` リソース
///
/// ビューごとの「前フレーム（prev_frame）・今回フレーム（current_frame）」の
/// キュー情報を保持するリソース。
///
/// `pub struct PendingCustomMeshQueues(pub PendingQueues);`
///
/// `PendingQueues` は `bevy_render::camera` で定義され、ビューごとに
/// 前回フレームと今回フレームのキュー状態を比較し、変更のあったエンティティ
/// のみを効率的に処理するために使われる。`Deref` / `DerefMut` により内部の
/// `PendingQueues` メソッドを直接呼び出せる。
///
/// - `prepare_for_new_frame(view_entity)` — 今回フレーム用のキュー状態をリセット・準備
/// - `prev_frame` / `current_frame` — 前回・今回のキュー参照
///
/// ----------------------------------------------------------------------------
#[derive(Default, Deref, DerefMut, Resource)]
pub struct PendingCustomMeshQueues(pub PendingQueues);


/// ----------------------------------------------------------------------------
/// `queue_custom_mesh_pipeline` システム
///
/// `Render` スケジュールの `RenderSystems::Queue` セットで毎フレーム実行され、
/// 可視状態にある `CustomRenderedEntity` メッシュを `Opaque3d` レンダーフェーズに
/// 登録します。
///
/// システムパラメータ（Bevy 0.20 API）:
///   - `pipeline_cache: Res<PipelineCache>` — GPUパイプラインキャッシュ。
///     パイプラインの特殊化・作成に使用。
///   - `custom_mesh_pipeline: Res<CustomMeshPipeline>` — 自作パイプラインリソース。
///   - `(mut opaque_render_phases, opaque_draw_functions)`:
///     `ResMut<ViewBinnedRenderPhases<Opaque3d>>` と `Res<DrawFunctions<Opaque3d>>`。
///     ビューごとのバイン型レンダーフェーズと、そのフェーズで使う描画関数。
///   - `mut specialized_mesh_pipelines: ResMut<SpecializedMeshPipelines<CustomMeshPipeline>>`:
///     特殊化パイプラインのキャッシュ。
///   - `views: Query<(&RenderVisibleEntities, &ExtractedView)>`:
///     各ビューの可視エンティティリストと抽出済みビュー情報。
///   - `view_key_cache: Res<ViewKeyCache>`:
///     ビューごとのパイプラインキー（`MeshPipelineKey`）キャッシュ。
///   - `(render_meshes, render_mesh_instances)`:
///     `Res<RenderAssets<RenderMesh>>` と `Res<RenderMeshInstances>`。
///     レンダー用メッシュアセットとインスタンス変換情報。
///   - `mut change_tick: Local<Tick>`:
///     パイプライン変更を追跡するローカルティック（システム呼び出し間で保持）。
///   - `mesh_allocator: Res<MeshAllocator>`:
///     メッシュスラブ（GPUバッチング用の頂点/インデックスバッファ塊）を管理。
///   - `gpu_preprocessing_support: Res<GpuPreprocessingSupport>`:
///     GPUプリプロセッシング（メッシュレット化等）のサポート有無。
///   - `dirty_specializations: Res<DirtySpecializations>`:
///     前フレームから変更のあった特殊化（メッシュ／ビュー）のリスト。
///   - `mut pending_custom_mesh_queues: ResMut<PendingCustomMeshQueues>`:
///     キュー状態の管理リソース。
///   - `mut mesh_instances_queued_this_iteration_scratch_space: Local<MainEntityHashSet>`:
///     今回のイテレートでキューに入れたメッシュインスタンスのスクラッチ領域。
///     `MainEntityHashSet` は Bevy 0.20 で `EntityEquivalentHashSet` の別名となり
///     `EntitySet` トレイトを実装。
///
/// ----------------------------------------------------------------------------
pub fn queue_custom_mesh_pipeline(

    pipeline_cache: Res<PipelineCache>,

    custom_mesh_pipeline: Res<CustomMeshPipeline>,

    (
        mut opaque_render_phases,
        opaque_draw_functions
    ): (
        ResMut<ViewBinnedRenderPhases<Opaque3d>>,
        Res<DrawFunctions<Opaque3d>>,
    ),

    mut specialized_mesh_pipelines: ResMut<SpecializedMeshPipelines<CustomMeshPipeline>>,

    views: Query<(&RenderVisibleEntities, &ExtractedView)>,

    view_key_cache: Res<ViewKeyCache>,

    (
        render_meshes,
        render_mesh_instances
    ): (
        Res<RenderAssets<RenderMesh>>,
        Res<RenderMeshInstances>
    ),

    mut change_tick: Local<Tick>,

    mesh_allocator: Res<MeshAllocator>,

    gpu_preprocessing_support: Res<GpuPreprocessingSupport>,

    dirty_specializations: Res<DirtySpecializations>,

    mut pending_custom_mesh_queues: ResMut<PendingCustomMeshQueues>,

    mut mesh_instances_queued_this_iteration_scratch_space: Local<MainEntityHashSet>,

) {
    // --- 描画関数IDの取得 ------------------------------------------------
    // `opaque_draw_functions.read().id::<DrawSpecializedPipelineCommands>()`
    //   - `DrawFunctions<Opaque3d>` から、`DrawSpecializedPipelineCommands`（カスタム描画コマンド）
    //     の関数IDを取得。このIDはフェーズアイテムに紐付けられ、描画時にどの
    //     `Draw` トレイト実装を使うかを決定する。
    let draw_function = opaque_draw_functions.read().id::<DrawSpecializedPipelineCommands>();

    // --- 各ビュー（カメラ）について処理 -----------------------------------
    for (view_visible_entities, view) in views.iter() {

        // 該当ビューの Opaque3d フェーズを取得。なければスキップ。
        let Some(opaque_phase) = opaque_render_phases.get_mut(&view.retained_view_entity) else {
            continue;
        };

        // ビューごとのパイプラインキー（view_key）をキャッシュから取得。
        let Some(&view_key) = view_key_cache.get(&view.retained_view_entity) else {
            continue;
        };

        // このビューにおいて `CustomRenderedEntity` を持つ可視エンティティリストを取得。
        // 存在しなければこのビューには描画対象がなくスキップ。
        let Some(render_visible_mesh_entities) = view_visible_entities.get::<CustomRenderedEntity>() else {
            continue;
        };

        // 今回フレーム用のキュー状態を準備。
        let view_pending_custom_mesh_queues = pending_custom_mesh_queues.prepare_for_new_frame(view.retained_view_entity);

        // --- 前フレームから変更があり、キューから除外すべきエンティティ ---
        // `dirty_specializations.iter_to_dequeue(view_entity, visible_entities)`
        //   - 変更によりパイプライン特殊化が不要になった、またはエンティティが消滅した
        //     エンティティを列挙し、フェーズから削除する。
        for &main_entity in dirty_specializations.iter_to_dequeue(view.retained_view_entity, render_visible_mesh_entities) {
            opaque_phase.remove(main_entity);
        }

        // --- 新規・変更のあるエンティティをフェーズに登録 ----------------
        // `dirty_specializations.iter_to_queue(...)`
        //   - 前フレームから変更があり、今回新しくキューに入れるべきエンティティを列挙。
        //   - `&view_pending_custom_mesh_queues.prev_frame` と比較して差分を検出。
        //   - `mesh_instances_queued_this_iteration_scratch_space` は重複登録防止用スクラッチ。
        for (render_entity, visible_entity) in dirty_specializations.iter_to_queue(
            view.retained_view_entity,
            render_visible_mesh_entities,
            &view_pending_custom_mesh_queues.prev_frame,
            &mut mesh_instances_queued_this_iteration_scratch_space,
        ) {
            // レンダーメッシュインスタンスデータ（変換行列・メッシュアセットID等）を取得。
            let Some(mesh_instance) =
            render_mesh_instances.render_mesh_queue_data(*visible_entity) else {
                // メッシュインスタンスデータがない場合は今回フレームキューに記録してスキップ。
                view_pending_custom_mesh_queues.current_frame.insert((*render_entity, *visible_entity));
                continue;
            };

            // レンダーメッシュアセット（頂点バッファ・インデックスバッファ等）を取得。
            let Some(mesh) = render_meshes.get(mesh_instance.mesh_asset_id()) else {
                continue;
            };

            // GPUバッチング用のメッシュスラブを取得。
            // `mesh_allocator.mesh_slabs(mesh_asset_id)` は、同じメッシュアセットを
            // 持つインスタンスをまとめてGPUに送るためのバッファ塊情報を返す。
            let Some(mesh_slabs) = mesh_allocator.mesh_slabs(&mesh_instance.mesh_asset_id()) else {
                continue;
            };

            // --- メッシュパイプラインキーの合成 ---------------------------
            // `MeshPipelineKey::from_primitive_topology_and_strip_index(topology, index_format)`
            //   - メッシュのトポロジー（三角形リスト等）とインデックス形式（U16/U32等）から
    //     パイプラインキーの一部を生成。
            //   - `view_key`（ビュー由来のキー、MSAAやターゲットフォーマット等）にOR合成し、
            //     最終的な特殊化キーとする。
            let mut mesh_key = view_key;
            mesh_key |= MeshPipelineKey::from_primitive_topology_and_strip_index(
                mesh.primitive_topology(),
                mesh.index_format(),
            );

            // --- パイプラインの特殊化 ------------------------------------
            // `specialized_mesh_pipelines.specialize(&pipeline_cache, &custom_mesh_pipeline, mesh_key, &mesh.layout)`
            //   - `SpecializedMeshPipelines::specialize` は、パイプラインキーと頂点レイアウトに
    //     基づいて `RenderPipeline` を生成（またはキャッシュから取得）し、
            //     `RenderPipeline` ID（`CachedRenderPipelineId`）を返す。
            //   - 中で `CustomMeshPipeline::specialize(...)` が呼ばれ、`RenderPipelineDescriptor`
    //     が構築される。
            let pipeline_id = specialized_mesh_pipelines.specialize(
                &pipeline_cache,
                &custom_mesh_pipeline,
                mesh_key,
                &mesh.layout,
            )
            .expect("Failed to specialize mesh pipeline");

            // ティックを進めて変更を追跡。
            let next_change_tick = change_tick.get() + 1;
            change_tick.set(next_change_tick);

            // --- Opaque3d フェーズへ登録 ---------------------------------
            // `opaque_phase.add(...)` はバイン型レンダーフェーズにアイテムを追加。
            // 引数:
            //   1. Opaque3dBatchSetKey — バッチセットのキー（描画関数・パイプライン・
            //      マテリアルバインドグループインデックス・メッシュスラブ等）
            //   2. Opaque3dBinKey — ビンキングキー（メッシュアセットID等で、同じメッシュを
            //      まとめて描画するグループ単位）
            //   3. (render_entity, visible_entity) — メインエンティティとレンダーエンティティ
            //   4. current_uniform_index — モデル行列ユニフォームのインデックス
            //   5. BinnedRenderPhaseType::mesh(...) — バッチ化可否とGPUプリプロセッシング対応
            opaque_phase.add(

                Opaque3dBatchSetKey {

                    draw_function,
                    pipeline: pipeline_id,
                    material_bind_group_index: None, // ここでは専用マテリアルバインドグループを使わない
                    slabs: mesh_slabs,
                    lightmap_slab: None,

                },

                Opaque3dBinKey {

                    asset_id: mesh_instance.mesh_asset_id().into(),

                },

                (*render_entity, *visible_entity),

                mesh_instance.current_uniform_index,

                BinnedRenderPhaseType::mesh(
                    mesh_instance.should_batch(),  // 自動GPUバッチ化可能か
                    &gpu_preprocessing_support,    // GPUプリプロセッシングサポート
                ),

            );

        }

    }

}

// ============================================================================
// 補足: Bevy 0.20 における主なAPIと役割
// ============================================================================
//
// - `PendingQueues` (bevy_render::camera): ビューごとの前フレーム/今回フレーム
//   キュー情報。`prepare_for_new_frame(view_entity)` で今回用をリセット。
//   `PendingCustomMeshQueues(pub PendingQueues)` は `Deref`/`DerefMut` でラップ。
// - `ViewBinnedRenderPhases<Opaque3d>` (bevy_render::render_phase):
//   `HashMap<RetainedViewEntity, BinnedRenderPhase<Opaque3d>>` を内部に持つ。
//   ビューごとに「バイン（Bin）」単位で整理されたレンダーフェーズ。
//   `get_mut(view_entity)`, `add(...)`, `remove(entity)` を持つ。
// - `DrawFunctions<Opaque3d>` (bevy_render::render_phase):
//   フェーズに登録可能な描画関数のコレクション。`.id::<T>()` でID取得。
// - `SpecializedMeshPipelines<P>` (bevy_render::render_resource):
//   特殊化パイプラインのキャッシュ。`specialize(&cache, &pipeline, key, layout)` でID取得。
// - `RenderVisibleEntities` (bevy_render::view): ビューから見えるエンティティの
//   コンポーネント別リスト。`.get::<T>()` で特定コンポーネント保持者を取得。
// - `ExtractedView` (bevy_render::view): 抽出済みビュー情報。`retained_view_entity`
//   (`RetainedViewEntity`) を持つ。
// - `ViewKeyCache` (bevy_render::pbr): ビューごとの `MeshPipelineKey` キャッシュ。
// - `RenderAssets<RenderMesh>` (bevy_render::render_asset):
//   レンダーワールド用メッシュアセットの管理リソース。`.get(asset_id)` で取得。
// - `RenderMeshInstances` (bevy_render::pbr): メッシュインスタンス（変換・
//   ユニフォームインデックス等）の管理。`.render_mesh_queue_data(entity)` で取得。
// - `MeshAllocator` (bevy_render::mesh::allocator): メッシュスラブ（GPUバッチング
//   用バッファ塊）を管理。`.mesh_slabs(asset_id)` でスラブ取得。
// - `GpuPreprocessingSupport` (bevy_render::batching::gpu_preprocessing):
//   GPUプリプロセッシング（メッシュレット化等）のサポート有無。
// - `DirtySpecializations` (bevy_render::camera): 前フレームから変更のあった
//   特殊化情報。`iter_to_dequeue` / `iter_to_queue` で差分エンティティを列挙。
// - `MainEntityHashSet` (bevy_render::sync_world): Bevy 0.20 では
//   `EntityEquivalentHashSet` の別名で、`EntitySet` トレイトを実装。
// - `Opaque3dBatchSetKey` / `Opaque3dBinKey` (bevy_core_pipeline::core_3d):
//   バッチセットキーとビンキングキー。`Opaque3d` フェーズへの登録に使用。
//   `draw_function`, `pipeline`, `slabs`, `asset_id` 等を含む。
// - `BinnedRenderPhaseType::mesh(should_batch, &gpu_preprocessing_support)`:
//   メッシュ用バイン相の種別。自動バッチ化可否とGPUプリプロセッシング対応を指定。
// - `PipelineCache` (bevy_render::render_resource): GPUパイプラインキャッシュ。
//   `specialize` の結果をキャッシュし、重複パイプライン生成を避ける。
//
// Bevy 0.20 変更点に関する補足:
// - Render スケジュール内のシステムセット順序が `chain_weak` に緩和され、
//   データアクセスが競合しない限り隣接セット間で並列実行されうる。
//   `Commands` 等の同期ポイントや排他システムは従来通り順序が保証される。
// - `MainEntityHashSet`/`MainEntityHashMap` は `EntityEquivalentHashSet`/`EntityEquivalentHashMap`
//   の別名となり、`EntitySet` トレイトを実装。
// - WESL がシェーダー標準言語（本モジュールでは間接的に `pipeline.rs` 経由で関連）。
//
// ============================================================================
// 補足: このファイルを実際にビルドに組み込む場合
// ============================================================================
//
// 1. `src/specializedmesh.rs` のモジュール宣言を差し替え:
//
//    mod queue_annotated;   // 追加
//    // mod queue;           // 削除またはコメントアウト
//
// 2. `use queue::{...}` は `use queue_annotated::{...}` に差し替えます。
//
// 3. 元の `queue.rs` はディスク上に残しておき、参照用として比較に使ってください.
//
// ============================================================================


```


## pipeline
``` rust

use bevy_specialized_mesh_pipeline_practice::*;

use crate::specializedmesh::SHADER_ASSET_PATH;


// annotated by Nemotron 3.5 super VL
// ============================================================================
// pipeline_annotated.rs
// Bevy 0.20 対応。カスタム特殊化メッシュパイプラインの定義
//
// このファイルは `src/specializedmesh/pipeline.rs` と同じ階層に配置します。
// 元のファイルを直接編集せず、学習・比較用の参考実装として保持します。
//
// 実際にビルドに組み込む場合は、親モジュール (`src/specializedmesh.rs`) に
// `mod pipeline_annotated;` を追加し、`mod pipeline;` を削除（またはコメントアウト）して
// 重複定義を避けてください。また `SHADER_ASSET_PATH` は `src/specializedmesh.rs`
// で定義されているため、annotated 側でも `use crate::specializedmesh::SHADER_ASSET_PATH;`
// で参照しています。
//
// ============================================================================

/// ----------------------------------------------------------------------------
/// 概要
///
/// このモジュールは、カスタムシェーダーを用いた「特殊化メッシュパイプライン」
/// (`SpecializedMeshPipeline`) を実装します。
///
/// Bevy の `SpecializedMeshPipeline` トレイトは、メッシュのトポロジーや頂点属性
/// レイアウトに応じて、実行時に `RenderPipelineDescriptor`（レンダーパイプライン記述子）
/// を動的に生成する仕組みです。たとえば「頂点カラーあり/なし」や「圧縮位置属性
/// あり/なし」などのバリエーションを、シェーダ定義（shader_defs）を切り替えることで
/// 1つのシェーダーAssetから複数のパイプラインを派生できます。
///
/// 本モジュールの役割:
///   1. `CustomMeshPipeline` リソース（`MeshPipeline` とシェーダーハンドルを保持）
///   2. `init_custom_mesh_pipeline` システム（レンダー起動時にリソースを初期化）
///   3. `SpecializedMeshPipeline` トレイトの実装（`specialize` によりパイプライン記述子を構築）
/// ----------------------------------------------------------------------------


/// ----------------------------------------------------------------------------
/// `CustomMeshPipeline` リソース
///
/// Bevy 標準の `MeshPipeline`（ビュー・モデル・メッシュ用バインドグループレイアウト等を
/// 保持する標準パイプライン雛形）と、カスタムシェーダーの `Handle<Shader>` を
/// 1つのリソースにまとめた構造体。
///
/// `SpecializedMeshPipeline` トレイトを実装するための「元になるパイプライン情報」
/// として機能します。
/// ----------------------------------------------------------------------------
#[derive(Resource)]
pub struct CustomMeshPipeline {

    /// Bevy 標準のメッシュパイプライン。
    /// ビューレイアウト（View bind group layout）、モデル行列レイアウト（Model bind group
    /// layout）など、レンダーパイプライン構築に必要な共通レイアウトを提供する。
    mesh_pipeline: MeshPipeline,

    /// カスタムシェーダーのアセットハンドル。
    /// `asset_server.load(SHADER_ASSET_PATH)` で読み込まれ、頂点シェーダー・フラグメント
    /// シェーダーの両方で使用される。
    shader_handle: Handle<Shader>,

}


/// ----------------------------------------------------------------------------
/// `init_custom_mesh_pipeline` システム
///
/// `RenderStartup` スケジュールで実行され、`CustomMeshPipeline` リソースを
/// レンダーワールドに挿入します。
///
/// システムパラメータ:
///   - `mut commands: Commands` — リソース挿入用
///   - `asset_server: Res<AssetServer>` — シェーダーアセットの非同期読み込み
///   - `mesh_pipeline: Res<MeshPipeline>` — Bevy 標準メッシュパイプライン（参照）
///
/// 処理の流れ:
///   1. `asset_server.load(SHADER_ASSET_PATH)` でカスタムシェーダー（`.wesl`）を読み込み、
///      `Handle<Shader>` を取得する。
///  2. `mesh_pipeline.clone()` で標準パイプラインを複製し、`CustomMeshPipeline` を構築。
///  3. `commands.insert_resource(...)` でレンダーワールドリソースとして登録する。
///
/// 注意: `Mesh` パイプラインは `RenderStartup` の `MeshPipelineSystems` セットで初期化される
/// ため、`.after(MeshPipelineSystems)` で順序を指定する必要がある（`custom_mesh_annotated.rs`
/// 側のプラグイン登録で指定済み）。
/// ----------------------------------------------------------------------------
pub fn init_custom_mesh_pipeline(
    mut commands: Commands,
    asset_server: Res<AssetServer>,
    mesh_pipeline: Res<MeshPipeline>,
) {
    let shader_handle: Handle<Shader> = asset_server.load(SHADER_ASSET_PATH);

    commands.insert_resource(
        CustomMeshPipeline {
            mesh_pipeline: mesh_pipeline.clone(),
            shader_handle,
        }
    );

}


/// ----------------------------------------------------------------------------
/// `SpecializedMeshPipeline` トレイト実装
///
/// `CustomMeshPipeline` に対して `SpecializedMeshPipeline` を実装し、
/// メッシュの頂点レイアウトやトポロジーに応じて `RenderPipelineDescriptor` を
/// 動的に生成する。
///
/// トレイト定義場所: `bevy_render::render_resource::SpecializedMeshPipeline`
///
/// 関連型:
///   - `type Key = MeshPipelineKey` — 特殊化のキー。メッシュのプリミティブトポロジー、
///     インデックス形式、MSAAサンプル数、ターゲットフォーマットなどをエンコードする。
///     `queue.rs` で `MeshPipelineKey::from_primitive_topology_and_strip_index(...)` で構築される。
///
/// メソッド:
///   - `specialize(&self, mesh_key, layout) -> Result<RenderPipelineDescriptor, ...>`
///     メッシュ頂点バッファレイアウトに基づいてパイプライン記述子を組み立てる。
/// ----------------------------------------------------------------------------
impl SpecializedMeshPipeline for CustomMeshPipeline {

    type Key = MeshPipelineKey;

    // メッシュのレイアウト情報に基づいてパイプライン定義をカスタマイズする
    fn specialize(

        &self,
        mesh_key: Self::Key,
        layout: &MeshVertexBufferLayoutRef,

    ) -> Result<RenderPipelineDescriptor, SpecializedMeshPipelineError> {

        // --- シェーダ定義（shader_defs）と頂点属性リストの構築 ----------------

        let mut shader_defs = Vec::new();

        let mut vertex_attributes = Vec::new();

        // 位置属性 ATTRIBUTE_POSITION の検証とアライメント設定
        // `Mesh::ATTRIBUTE_POSITION` は頂点位置（vec3）の属性名定数。
        // `layout.0.contains(...)` で、このメッシュが位置属性を持つか判定。
        if layout.0.contains(Mesh::ATTRIBUTE_POSITION) {

            // `MeshAttributeCompressionFlags::COMPRESS_POSITION`:
            // 位置属性が圧縮フォーマット（例: 16bit浮動小数点）で格納されているか。
            // 圧縮済みの場合、シェーダー側でデコード用マクロを有効にするため
            // シェーダ定義 "VERTEX_POSITIONS_COMPRESSED" を追加する。
            if layout.0.get_attribute_compression().contains(MeshAttributeCompressionFlags::COMPRESS_POSITION) {

                shader_defs.push("VERTEX_POSITIONS_COMPRESSED".into());

            }

            // `at_shader_location(0)`: 頂点シェーダーの `location(0)` にバインドするよう指定。
            // シェーダー側の `in` 変数のロケーションと一致させる必要がある。
            vertex_attributes.push(Mesh::ATTRIBUTE_POSITION.at_shader_location(0));

        }

        // カラー属性を持っているものを検出し、シェーダー定義を有効にする
        // `Mesh::ATTRIBUTE_COLOR` は頂点カラー（vec4）の属性名定数。
        // 位置と同様に `contains` で存在を確認し、持っていれば
        // シェーダ定義 "VERTEX_COLORS" を有効にし、ロケーション 1 を割り当てる。
        //
        // !! 注意: ロケーション番号をシェーダー側と一致させないと、
        // 頂点カラーが正しく渡らず表示がおかしくなる。過去にこの書き損じで
        // カラーが表示されなかった教訓あり。
        if layout.0.contains(Mesh::ATTRIBUTE_COLOR) {
            shader_defs.push("VERTEX_COLORS".into());
            // シェーダーのロケーションと合致させる
            vertex_attributes.push(Mesh::ATTRIBUTE_COLOR.at_shader_location(1));
        }


        // --- 頂点バッファレイアウトの自動抽出 --------------------------------

        // `layout.0.get_layout(&vertex_attributes)?`
        //   - 集められた頂点属性リストから、自動的に `VertexBufferLayout` を生成する。
        //   - 各属性のフォーマット（float32x3 など）、オフセット、ステップモードを
        //     `MeshVertexBufferLayoutRef` 内の情報から導出。
        //   - 失敗（属性が未定義など）の場合は `?` により `Err` を伝播。
        let vertex_buffer_layout = layout.0.get_layout(&vertex_attributes)?;


        // --- ビューレイアウトの取得 ------------------------------------------

        // `self.mesh_pipeline.get_view_layout(MeshPipelineViewLayoutKey::from(mesh_key))`
        //   - `MeshPipeline` が保持するビューバインドグループレイアウトを取得。
        //   - `MeshPipelineViewLayoutKey` は `mesh_key` から変換され、ビュー用の
        //      uniform バインドグループレイアウト（カメラ行列等）を識別する。
        //   - 戻り値の `view_layout` には `main_layout`（メイン）と `empty_layout`（空）が含まれる。
        let view_layout = self.mesh_pipeline.get_view_layout(MeshPipelineViewLayoutKey::from(mesh_key));


        // --- RenderPipelineDescriptor の構築 ---------------------------------

        Ok(RenderPipelineDescriptor {

            // パイプラインのデバッグ用ラベル
            label: Some("Specialized Mesh Pipeline".into()),

            // バインドグループレイアウトのリスト（インデックス順）
            layout: vec![
                view_layout.main_layout,   // bind group 0 : View（カメラ・ビュー行列等）
                view_layout.empty_layout,  // bind group 1 : Material（ここでは空のマテリアル）
                self.mesh_pipeline.mesh_layouts.model_only.clone(), // bind group 2 : Model Transform（モデル行列）
            ],

            // --- 頂点ステージ ------------------------------------------------
            vertex: VertexState {
                shader: self.shader_handle.clone(),          // 使用するシェーダー
                shader_defs: shader_defs.clone(),            // シェーダー定義マクロ（条件コンパイル用）
                buffers: vec![vertex_buffer_layout],         // 動的抽出した頂点バッファレイアウト
                ..default()
            },

            // --- フラグメントステージ ----------------------------------------
            fragment: Some(FragmentState {
                shader: self.shader_handle.clone(),
                shader_defs,
                targets: vec![Some(ColorTargetState {
                    format: mesh_key.target_format(),        // レンダーターゲットのピクセルフォーマット
                    blend: None,                             // ブレンドなし（不透明）
                    write_mask: ColorWrites::ALL,            // 全チャネル書き込み許可
                })],
                ..default()
            }
            ),

            // --- プリミティブステート ----------------------------------------
            primitive: PrimitiveState {
                topology: mesh_key.primitive_topology(),     // トポロジー（三角形リスト等）
                strip_index_format: mesh_key.strip_index_format(), // ストリップインデックス形式
                front_face: FrontFace::Ccw,                  // 前面を反時計回りとする
                cull_mode: Some(Face::Back),                 // 背面カリング有効
                polygon_mode: PolygonMode::Fill,             // 塗りつぶしモード
                ..default()
            },

            // --- 深度ステンシルステート --------------------------------------
            depth_stencil: Some(DepthStencilState {
                format: CORE_3D_DEPTH_FORMAT,               // Bevy 0.20 の標準3D深度フォーマット
                depth_write_enabled: Some(true),             // 深度書き込み有効
                depth_compare: Some(CompareFunction::GreaterEqual), // 奥行き比較関数
                stencil: default(),                          // ステンシル未使用
                bias: default(),                             // 深度バイアス未使用
            }),

            // --- マルチサンプリング -------------------------------------------
            multisample: MultisampleState {
                count: mesh_key.msaa_samples(),              // MSAAサンプル数（mesh_keyから）
                ..default()
            },
            ..default()

        }

        )
    }
}

// ============================================================================
// 補足: Bevy 0.20 における主なAPIと役割
// ============================================================================
//
// - `Resource` (bevy_ecs::resource): レンダーワールドやメインワールドで
//   共有されるリソースを示すトレイト。
// - `SpecializedMeshPipeline` (bevy_render::render_resource::SpecializedMeshPipeline):
//   メッシュの頂点レイアウト等に応じて `RenderPipelineDescriptor` を動的に
//   生成するトレイト。`type Key` で特殊化キーを、`specialize` で記述子を返す。
// - `SpecializedMeshPipelines<P>` (bevy_render::render_resource):
//   `SpecializedMeshPipeline` の特殊化結果をキャッシュするリソース。
//   `specialize(&pipeline_cache, &pipeline, key, layout)` でパイプラインIDを取得。
// - `SpecializedMeshPipelineError` (bevy_render::render_resource):
//   `specialize` のエラー型。
// - `MeshPipeline` (bevy_pbr): ビュー・モデル・メッシュ用バインドグループ
//   レイアウトを保持するBevy標準メッシュパイプライン。
// - `MeshPipelineKey` (bevy_pbr): メッシュ特殊化のキー。トポロジー、インデックス
//   形式、MSAA数、ターゲットフォーマット等をエンコード。
//   - `target_format()`, `primitive_topology()`, `strip_index_format()`, `msaa_samples()`
// - `MeshPipelineViewLayoutKey` (bevy_pbr): ビューレイアウトのキー。
//   `MeshPipelineViewLayoutKey::from(mesh_key)` で生成。
// - `MeshVertexBufferLayoutRef` (bevy_render::mesh): 頂点バッファレイアウト参照。
//   `contains()`, `get_attribute_compression()`, `get_layout(&attrs)` を持つ。
// - `Mesh::ATTRIBUTE_POSITION` / `Mesh::ATTRIBUTE_COLOR` (bevy_render::mesh):
//   頂点属性の定数。`at_shader_location(n)` でシェーダーロケーションを指定。
// - `MeshAttributeCompressionFlags` (bevy_render::mesh):
//   頂点属性の圧縮フラグ（`COMPRESS_POSITION` など）。
// - `RenderPipelineDescriptor` (bevy_render::render_resource):
//   グラフィックスパイプラインの完全な記述子（layout, vertex, fragment,
//   primitive, depth_stencil, multisample等）。
// - `VertexState` / `FragmentState` (bevy_render::render_resource):
//   頂点・フラグメントシェーダーの状態。`shader` (Handle<Shader>),
//   `shader_defs` (Vec<String>), `buffers` / `targets` を持つ。
// - `ColorTargetState` (bevy_render::render_resource): カラーレンダーターゲットの
//   フォーマット・ブレンド・書き込みマスク。
// - `PrimitiveState` (bevy_render::render_resource): トポロジー、カリング、ポリゴンモード等。
// - `DepthStencilState` (bevy_render::render_resource): 深度・ステンシル設定。
//   `CORE_3D_DEPTH_FORMAT` は Bevy 0.20 の標準3D深度フォーマット。
// - `MultisampleState` (bevy_render::render_resource): MSAAサンプル数等。
// - `ColorWrites::ALL` (bevy_render::render_resource): 全カラーチャネル書き込み許可。
// - `Handle<Shader>` (bevy_asset): シェーダーアセットへのハンドル。`.wesl`（Bevy 0.20 標準）。
//
// Bevy 0.20 変更点に関する補足:
// - WESL がシェーダーの標準言語となり、naga_oil プリプロセッサは廃止。
//   シェーダー拡張子は `.wesl`（本プロジェクトでは `SHADER_ASSET_PATH` で指定）。
// - Extraction がワールド汎用化されたが、本ファイルはレンダーリソースの定義に
//   関わるため、直接的な変更点は少ない。
//
// ============================================================================
// 補足: このファイルを実際にビルドに組み込む場合
// ============================================================================
//
// 1. `src/specializedmesh.rs` のモジュール宣言を差し替え:
//
//    mod pipeline_annotated;   // 追加
//    // mod pipeline;           // 削除またはコメントアウト
//
// 2. `use pipeline::{...}` は `use pipeline_annotated::{...}` に差し替えます。
//
// 3. 元の `pipeline.rs` はディスク上に残しておき、参照用として比較に使ってください。
//
// ============================================================================


```


## wesl
```rust

//! `specialized_mesh_pipeline_annotated.wesl`
//!
//! `specialized_mesh_pipeline.rs` 用の WESL (WGSL) シェーダー。
//! 条件付きコンパイル（@if）を用いてメッシュの頂点カラーや位置圧縮を動的に切り替えます。

import bevy_pbr::render::{
    mesh_functions,
    view_transformations::position_world_to_clip
};

/// 【入力頂点構造体: Vertex】
/// 特殊化パイプラインから渡される頂点属性。
struct Vertex {
    /// GPUインスタンス描画用の組み込みインデックス
    @builtin(instance_index) instance_index: u32,

    /// 条件付き属性: 位置座標圧縮時の定義切り替え
    @if(VERTEX_POSITIONS_COMPRESSED)
    @location(0) compressed_position: vec4<f32>,
    @else
    @location(0) position: vec3<f32>,

    /// 条件付き属性: 頂点カラーが含まれているか判定
    @if(VERTEX_COLORS)
    @location(1) color: vec4<f32>,
};

struct VertexOutput {
    @builtin(position) clip_position: vec4<f32>,
    @location(0) world_position: vec4<f32>,
    @if(VERTEX_COLORS)
    @location(1) color: vec3<f32>,
};

@vertex
fn vertex(vertex: Vertex) -> VertexOutput {
    var out: VertexOutput;
    
    // インスタンスインデックスに基づきモデル変換行列（Transform）を取得
    var world_from_local = mesh_functions::get_world_from_local(vertex.instance_index);

@if(VERTEX_POSITIONS_COMPRESSED) {
    let mesh_metadata = bevy_pbr::render::mesh_functions::get_metadata(vertex.instance_index);
    let vertex_position = bevy_render::utils::decompress_vertex_position(
        vertex.compressed_position, 
        mesh_metadata.aabb_center, 
        mesh_metadata.aabb_half_extents
    );
}
@else {
    let vertex_position = vertex.position;
}

    out.world_position = mesh_functions::mesh_position_local_to_world(world_from_local, vec4(vertex_position, 1.0));
    out.clip_position = position_world_to_clip(out.world_position.xyz);

    @if(VERTEX_COLORS)
    out.color = vertex.color.rgb;

    return out;
}

@fragment
fn fragment(in: VertexOutput) -> @location(0) vec4<f32> {
    // 頂点カラーが存在する場合はその色を出力、存在しない場合は白（1.0, 1.0, 1.0）へフォールバック
    @if(VERTEX_COLORS)
    let color = in.color;
    @else
    let color = vec3<f32>(1.0, 1.0, 1.0);

    return vec4(color, 1.0);
}


```