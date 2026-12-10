# keel Architecture & Operations Blueprint

> **最終更新**: 2026-12-11
> **対象**: B2B 業務 Web アプリの自律型 AI 受託開発基盤 `keel`

---

## 1. ビジョンと基本思想

### ゴール
B2B 業務 Web アプリの受託開発において、**人間はクライアントとの要件・期待値確認と非同期の進捗確認（ゲート）に集中**し、実装・レビュー・マージ・QA・セキュリティ検証・負荷テスト・デプロイを **AI が自律的に高品質で回し続ける開発基盤 `keel`** を構築する。

### 設計原則（Lauren Tan `@poteto` / `pstack` の思想を受託開発に特化）

1. **Trust first, then parallel（信頼が先、並列化は後）**
   - ガードレールと検証基盤が固まる前に並列数を上げると Slop（低品質コード）を量産するだけ。まず 1 レーンで完全に信頼できる仕組みを作る。
2. **強制力の逆ピラミッド（強い順に落とす）**
   ```
   1. コード構造・型設計（間違ったコードをコンパイル不能にする）
   2. 静的解析（Lint / 依存関係チェック / 型 / CI）
   3. 実環境での検証（実 DB + 実ブラウザで動かした証拠を出す）
   4. 文章（Playbook / Skill）
   5. 人間レビュー（最後の手段）
   ```
3. **1 ミス = 1 ルール（ラチェット運用）**
   - Agent のミスを見つけたら、`AGENTS.md` に注意書きを足さない。`keel rule new` で Lint ルールや共通部品を追加し、全案件へ配布して二度と同じミスが起きない構造にする。
4. **決定的な処理は CLI、判断だけ Agent**
   - `keel` CLI は **LLM を一切呼ばない**。すべてのコマンドは `--json` 出力に対応し、人間・Agent・CI が同じコマンドを実行する。
5. **「A案とB案どっち？」を構造で消す**
   - **How（作り方）の迷い**：固定スタック・固定構造・Lint で選択肢自体を消す。
   - **What（細かい業務仕様）の迷い**：B2B 標準デフォルト仕様をコードと型に内蔵し、着工前に 1 回だけ抜け漏れを一括質問する。開発中は可逆な判断で人間に聞かず、安全側で仮決定して PR 本文の `Assumptions` に記録する。
6. **腐るドキュメントを作らない**
   - 手書きの仕様書やコード内コメントは原則禁止（Lint で強制）。要件の正本は **Linear Issue**、アプリの地図はコードから自動生成する **Feature Map（JSON）** に統一する。

### やらないと決めたこと（削ぎ落とした機能）

| 廃止・保留項目 | 理由と代替手段 |
|---|---|
| `spec.yaml` / `keel spec check` | **廃止**。仕様の置き場を増やすと仕様変更のたびに同期（お守り）が発生する。要件と受け入れ条件は Linear Issue に一本化。 |
| `keel dispatch` / 自前 Dispatcher | **今は作らない**。まず Cursor 標準の Linear 連携 + Cursor Automations で回す。並列 3〜5 以上でロック競合が実証されてから薄い排他制御を検討。 |
| GitHub Merge Queue | **1〜2 並列では不要**。Branch Protection + GitHub Auto-merge で開始し、3 並列以上になった時点で GitHub 標準設定を ON にする。 |

---

## 2. 確定した技術スタック

### 案件アプリ（全案件で固定）

| レイヤー | 技術 | 補足・規約 |
|---|---|---|
| Frontend | React + Vite + TanStack（Router / Query / Table） | `@keel/ui` 共通部品経由を強制 |
| Backend | Hono + `@hono/zod-openapi` + Zod | OpenAPI スキーマをコードから自動生成 |
| DB / ORM | PostgreSQL + Drizzle ORM | **RLS なし**。`scopedRepo(ctx)` + 複合 FK + 自動テストの 3 重防御 |
| 非同期ジョブ | pg-boss（PoC 検証対象） | Postgres 上で完結させ運用対象を減らす |
| インフラ | AWS 東京（CloudFront + S3 / ECS Fargate / RDS） | Terraform + ecspresso。AWS Organizations でクライアント×環境ごとにアカウント分離 |
| 認証・決済 | 日本 B2B 向けプリセット（後続整備） | WorkOS / Cognito / Stripe / GMO-PG から案件選定 |

### B2B デフォルト業務仕様（Markdown ではなくコード・型・Lint に内蔵）

| デフォルト仕様 | 機械強制の方法 |
|---|---|
| 削除は論理削除 | 共通テーブル定義に `deletedAt` を必須化。生の `db.delete()` を Lint で禁止 |
| 日時は UTC 保存・JST 表示 | DB は `timestamptz` のみ許可（Lint）。UI は `<DateTime>` 部品必須、生 `Date` 整形を禁止 |
| 税計算は切捨て | テンプレート内蔵の `Money` / `calcTax()` ユーティリティ経由を強制 |
| 一覧は 20 件ページネーション | 共通 `PaginationSchema`（`default(20)`）+ 共通テーブル部品を必須化 |
| 同時更新は楽観ロック | 全テーブルに `version` カラムを持ち、`scopedRepo.update(ctx, id, expectedVersion, data)` の型引数で必須化 |
| エラー時はトースト＋項目別エラー | 共通 API エラー型 + `useAppMutation` フックに内蔵 |

### `keel` CLI ＆ Lint スタック

| 領域 | 技術 | 補足 |
|---|---|---|
| CLI 基盤 | Nix (`flake.nix`) / pnpm workspace / bun / Node.js | ryoppippi CLI stack 準拠 |
| ビルド・CLI・テスト | tsdown（`onlyBundle` 許可リスト方式） / gunshi / Vitest（in-source test） | 悪意ある依存混入を許可リストで防止 |
| Lint 統合（`keel lint`） | Biome（フォーマットのみ） / oxlint（主力） / `@keel/eslint-plugin`（独自ルール） / dependency-cruiser / ls-lint / tflint / squawk | 1 コマンドで全ツールを実行・集約 |

### AI ＆ SaaS 運用基盤

- **実装・QA Agent**：Cursor Cloud Agent（Ultra）、Linear 連携、Cursor Automations、`pstack` ベース Playbook
- **ローカル・基盤開発**：Claude Code（Ultra）、Claude Security プラグイン
- **レビュー・CI**：CodeRabbit、GitHub（Branch Protection / Auto-merge / Renovate / Blacksmith ランナー）
- **デザイン・監視**：Figma MCP、Sentry、CloudWatch

---

## 3. `keel` CLI の責務とモノレポ構成

### `keel` CLI コマンド一覧（全コマンド `--json` 対応・LLM 非依存）

| フェーズ | コマンド | 役割 |
|---|---|---|
| **最優先（PoC-0〜1）** | `keel lint [--fix] [--json]` | Biome / oxlint / ESLint（`@keel/eslint-plugin`） / dependency-cruiser / ls-lint /（対象時 tflint・squawk）を一括実行 |
| | `keel rule new <name>` | `packages/eslint-plugin` に独自 Lint ルール + RuleTester の TDD 雛形を生成 |
| | `keel verify [--json]` | 型チェック + `keel lint` + ユニット/API テスト + OpenAPI 差分チェックを一括実行（PR 必須ゲート） |
| **案件開発（PoC-1〜2）** | `keel new <project>` | `templates/app` から案件リポジトリを初期生成（GitHub / Linear / Cursor / CI / tfstate 設定含む） |
| | `keel dev up` / `down` | Nix 経由でローカル Postgres とアプリを起動・停止 |
| | `keel gen feature <name>` | 固定アーキテクチャ規約に沿った Feature 雛形ファイル一式を生成 |
| **検証・QA（PoC-2〜3）** | `keel featuremap [--json]` | Router + OpenAPI + `testId` を静的解析し、アプリの地図 JSON を自動生成 |
| | `keel qa run [--json]` | 隔離 Postgres 起動 → シード投入 → アプリ起動 → Playwright 実行 → 証跡回収 → 後片付け |
| **Security / 負荷 / Infra（PoC-4〜）** | `keel security static` | Semgrep + Gitleaks + Trivy（依存関係・Terraform IaC）を実行 |
| | `keel security dast <url>` | Schemathesis + OWASP ZAP + Nuclei を実行 |
| | `keel loadtest <url>` | k6 シナリオを実行し SLO 閾値を判定 |
| | `keel infra init/plan/apply` | 固定 AWS 構成の Terraform 配置・安全実行 |
| | `keel deploy <stg\|prod>` | SPA（S3+CloudFront）と API/Worker（ecspresso → ECS）をデプロイ |

### `keel` モノレポ内パッケージ構成

| パッケージ | 役割 | 案件への届き方 |
|---|---|---|
| `packages/cli` | `keel` CLI 本体 | Nix flake input / パッケージ配布 |
| `packages/eslint-plugin` | 独自 Lint ルール（生 `db` 禁止、物理 `delete` 禁止、生 `<button>` 禁止、コメント禁止等） | `@keel/eslint-plugin`（Renovate 自動更新） |
| `packages/config` | Biome / oxlint / ESLint / tsconfig / dependency-cruiser / ls-lint / tflint 共有 Preset | `@keel/config`（Renovate 自動更新） |
| `packages/runtime` | `scopedRepo`、論理削除・楽観ロック基盤、`Money`/`calcTax`、`PaginationSchema`、共通エラー型 | `@keel/runtime`（Renovate 自動更新） |
| `packages/ui` | `testId` 必須の共通 UI 部品（`<Button>`, `<TextField>`, `<Modal>`, `<DateTime>` 等） | `@keel/ui`（Renovate 自動更新） |
| `packages/e2e` | Playwright 共通ヘルパー（決定論的シード、QA 認証バイパス、証跡保存、暗黙エラー検知） | `@keel/e2e`（Renovate 自動更新） |
| `templates/app` | 案件アプリ初期雛形、CI、Cursor 設定、最小の `AGENTS.md`（コマンド索引のみ） | `keel new` で 1 回コピー |
| `infra/modules` | 固定 AWS 東京構成 Terraform モジュール | バージョン固定モジュール参照 |
| `skills/` | `pstack` ベースの薄い Agent Playbook（行動規範） | プラグイン／設定として配布 |

---

## 4. Feature Map と QA 自動化アーキテクチャ

### Feature Map の実装方式（静的解析による自動生成・ドリフトゼロ）

Poteto の汎用 `pstack` では Markdown（`features/*.md`）と定期メンテ（`/maintain-verification-skill`）を使うが、`keel` はスタックを完全固定できるため **コードから毎回 1 秒未満で JSON を自動生成** する。

1. **アプリコードに型と Lint で「地図の材料」を強制**
   - **ルート（TanStack Router）**：全ルートに `staticData: { featureId, title, allowedRoles, seedScenario }` を型必須・静的リテラル限定で宣言
   - **UI（React）**：`@keel/ui` の操作可能部品に `testId` prop を型必須化し、画面コードでの生 `<button>`/`<input>` を Lint で禁止
   - **API（Hono）**：`@hono/zod-openapi` + `requireRole([...])` でエンドポイントとロールを宣言
2. **`keel featuremap` が AST 解析で JSON を出力**
   ```json
   {
     "features": [
       {
         "id": "invoice.edit",
         "title": "請求書編集",
         "route": "/invoices/$invoiceId/edit",
         "allowedRoles": ["admin", "accounting"],
         "deniedRoles": ["viewer"],
         "seedScenario": "invoice-editable",
         "ui": [
           { "testId": "invoice.edit.title-input", "kind": "TextField", "label": "件名" },
           { "testId": "invoice.edit.save-btn", "kind": "Button", "label": "保存" },
           { "testId": "invoice.edit.delete-modal", "kind": "Modal" }
         ],
         "apis": [
           { "method": "GET", "path": "/api/invoices/:id", "roles": ["admin", "accounting", "viewer"] },
           { "method": "PATCH", "path": "/api/invoices/:id", "roles": ["admin", "accounting"] }
         ]
       }
     ]
   }
   ```
3. **責務の境界（重要）**
   - **Feature Map（JSON）＝ 今アプリにある構造の地図（As-Is）**。自動生成のため絶対に陳腐化しない。
   - **本来あるべき業務仕様（To-Be）＝ Linear Issue の受け入れ条件＋Figma**。仕様乖離は「独立 QA Agent による Issue 受け入れ検証＋人間の非同期確認」で防ぐ。

### 隔離 QA 環境（低コスト・高並列）

- **PR 単位の QA 環境では AWS RDS を立てない（追加課金 0 円）**。
- 各 Agent / CI コンテナ内で **Nix の PostgreSQL プロセスをネイティブ起動（1〜2 秒）** → Migration → 決定論的シード投入（複数テナント×全ロール） → QA 限定認証バイパス → 実 API + 実 Vite + Headless Chrome（Playwright / CDP）を起動してテストし、終了後に破棄。
- Docker-in-Docker の制約を回避でき、何並列で回しても DB が一切衝突しない。
- **暗黙エラーの自動失格**：Playwright 実行中に `console.error` / `pageerror` / 予期しない `5xx` API が 1 件でも出たら即 QA 失敗。

### 2 層 QA ＋ フィードバックループ

1. **第 1 層：実装 Agent の自己検証（PR 作成前）**
   - `keel verify` を通し、自分の変更箇所を実ブラウザで最小動作確認＋証跡取得して PR を作成。
2. **第 2 層：独立 QA Agent（別コンテキスト・別セッション）**
   - 入力：Linear Issue 受け入れ条件 + `featuremap.json` + PR diff
   - テストケース設計・十分性判定（正常系・異常系・権限/テナント分離・境界値 + 発散ケース：連打、ブラウザバック、途中リロード、空文字・超長文、楽観ロック競合等）
   - 隔離 QA 環境で Playwright テスト実行＋リアルタイム探索 QA
   - 失敗時は「再現手順 + 失敗テスト + スクショ/動画 + ログ」を実装 Agent へ差し戻し（**QA テストの assert 改変は CI で禁止**、最大 3 回リトライ、超過時は人間へエスカレーション）
   - 見つかったニッチなバグは **恒久 Playwright 回帰テスト** または **Property-Based Test（`fast-check`）** として資産化。

### Fuzz Swarm QA とタイミング制御（ECS 入れ替え問題への対策）

絶えず PR がマージされる共有 Staging ECS を直叩きすると、テスト途中でコンテナが入れ替わり結果が壊れる。Poteto のチーム（リリースボット `sandcastle`）がリリースカットで固定したビルドに対して 10 体以上の Fuzz Swarm を走らせる構造にならい、`keel` では次のように切り分ける：

- **普段の PR マージ**：各 PR の隔離コンテナ内で PR 単位 QA → マージ → Staging 自動デプロイ
- **Fuzz Swarm QA**：
  - **夜間バッチ / RC 作成時**：特定 commit SHA を固定し、各 Fuzz Agent コンテナ内でアプリ＋ローカル Postgres を起動して並列実行（ECS 影響ゼロ）
  - **本番リリースゲート時**：Staging への自動デプロイを一時ロックし、固定状態の AWS Staging 上で最終検証を実施

---

## 5. セキュリティ検証・負荷テスト設計（Enterprise なし・4 層防御）

Frontier Model は外部へのブラックボックス攻撃指示を安全ガードレールで拒否しやすい。一方、**自リポジトリのホワイトボックス監査と「攻撃を弾く防御テスト」の作成**には極めて高い性能を発揮する。そのため **「定番攻撃・ファジング＝ガードレールなしの専用ツール」「認可・業務ロジック破綻＝AI ホワイトボックス検証」** で分業する。

### 第 1 層：静的スキャン（PR ごと・OSS）
- **Semgrep**（コード脆弱性パターン：SQLi / XSS / SSRF）
- **Gitleaks**（シークレット誤コミット検知）
- **Trivy**（npm 依存関係・Docker CVE ＋ Terraform AWS 設定ミス検知）
- **`keel` 独自 Lint**（生 `db` 参照禁止など構造防御）

### 第 2 層：動的スキャン / DAST（リリースゲート・OSS）
- **Schemathesis**：`@hono/zod-openapi` の OpenAPI スキーマから全 API を Property-Based に自動ファジング
- **OWASP ZAP**（API / Baseline Scan：XSS、Cookie 属性、セキュリティヘッダー、情報漏洩）
- **Nuclei**（既知 CVE・設定ミス・露出エンドポイントの高速テンプレートスキャン）

### 第 3 層：AI ホワイトボックス監査＆認可防御テスト
- **Claude Security プラグイン**（Claude Ultra / GitHub Actions でソースコード脆弱性解析）
- **独立セキュリティ検証 Agent**：ソースコード + `featuremap.json` + OpenAPI を読み、以下を検証する Vitest / Playwright 回帰テストを自動生成・実行 → 突破できたら修正ループ：
  1. **IDOR / マルチテナント越え**：テナント A トークンでテナント B の全リソースを叩き 100% 403/404 を確認
  2. **権限昇格（BFLA）**：`deniedRoles` で全管理 API を直叩きし 100% 403 を確認
  3. **レースコンディション**：承認・更新・決済 API への同時並列リクエストで二重処理・楽観ロック突破がないか確認
  4. **エラー情報漏洩**：不正入力時にスタックトレースや内部情報が漏れないか確認
- *（オプション）* 隔離 Staging に対して OSS 自律ペンテストエージェント（**Strix** / **Shannon** 等）を併用可能。

### 第 4 層：負荷テスト（Staging＝本番ミラー）
- **k6**（TypeScript / JS、CLI 一発、`--json` 対応）：OpenAPI と `featuremap.json` から主要業務フローの負荷シナリオを Agent が生成。
- 合格基準（Threshold）をコード固定：例）`p95 < 500ms`、エラー率 `< 0.1%`、RDS CPU `< 70%`、コネクション枯渇・メモリリーク・N+1 クエリなし。
- 基準未達時はスロークエリ／プロファイル結果を実装 Agent に渡して改善→再計測。

### Staging 検証の安全ルール
1. **リリースゲート時は Staging 自動デプロイを一時ロック**して環境を固定
2. テスト終了後に **Staging DB を決定論的シードへ自動復元**（ゴミデータ除去）
3. AWS 規約違反（DDoS 相当）を防ぐため、k6 / ZAP の **VU・RPS 上限をコードでハードコード**

---

## 6. エンドツーエンド受託開発フロー

`★` が人間の作業。それ以外は AI / 自動処理。

### Phase ①：着工・仕様確定（人間のゲート）
1. **★ クライアントと要件・UI（Figma）を確定**
2. **★ 案件立ち上げ**：`keel new <project>` → `keel infra init stg` → `keel infra plan/apply` で Staging 構築
3. **抜け漏れの一括洗い出し（1 回だけ）**：Agent が Figma と要件を読み、`keel` デフォルト仕様で決まらない業務ルール・境界条件を質問リスト化
4. **★ 質問リストへまとめて回答** → 確定内容を **Linear Issue（受け入れ条件付き・小粒度）** へ分解・承認

### Phase ②：自律開発・QA ループ（人間は進捗確認のみ）
5. **自律実装（Cursor Cloud Agent）**：Linear Issue をトリガーに起動 → `keel gen feature` に沿って実装 → 細部は質問せず仮決定して PR の `Assumptions` に記録 → `keel verify` と最小動作確認・証跡付きで PR 作成
6. **レビュー・独立 QA ループ**：CodeRabbit + CI（`keel verify` + `keel security static`）+ 独立 QA Agent（Playwright / 発散 QA）を実行 → 失敗時は実装 Agent に差し戻し（最大 3 回）
7. **自動マージ → Staging 自動デプロイ**：全チェック通過で Auto-merge → `keel deploy stg` → 次の Issue が着火
8. **★ 人間の非同期確認**：PR コードは基本読まず、**Staging 実画面・QA 動画・PR の `Assumptions`** のみ確認。ズレがあれば Linear に 1 行 Issue を起票

### Phase ③：リリースゲート・本番構築・納品
9. **RC 固定・総合検証**：Staging デプロイ一時ロック → Fuzz Swarm QA + `keel security dast` + AI 認可・ロジック監査（Claude Security 含む）+ `keel loadtest`（k6）を実行 → 検出課題を修正
10. **最終受け入れチェック**：全 Linear Issue の受け入れ条件を QA Agent が一括検証
11. **本番デプロイ**：`keel infra init prod` → `keel infra plan/apply` → `keel deploy prod`
12. **★ クライアント確認・納品**

### 並行ループ：`keel` ラチェット運用
```
開発中に Agent のミス / Slop を発見
  → ローカル Claude Code で `keel rule new`（TDD で Lint ルール or 共通部品を追加）
  → `keel` をリリース
  → Renovate が全案件に更新 PR を自動作成 → CI で違反検出 → Agent が自動修正
```

---

## 7. 未決事項・今後のロードマップ

### 次に詰める具体設計（最優先）
1. **案件アプリの固定ディレクトリ規約**（Clean Architecture × Bulletproof React、Feature 横断処理の置き場）
2. **マルチテナント強制設計**（`scopedRepo(ctx)` の型設計・生 `db` 直接参照禁止 Lint）
3. **初期 Lint ルール一覧** と **新ルール配信時の段階導入方式**（既存案件の一斉停止を防ぐ `warn` → 自動修正 → `error` 運用）
4. **固定 AWS Terraform モジュール構成**（VPC / ECS / RDS / CloudFront+S3 / OIDC / tfstate）

### PoC で早期検証すべき技術リスク（優先度順）
1. **Cursor Cloud Agent 上での Nix（＋ローカル Postgres）の動作・起動速度・キャッシュ**
2. **Node.js バージョン統一ルール**（ローカル `flake.nix` / CI / 本番 ECS の一致。現在 `keel/flake.nix` は `nodejs_26`）
3. **`keel featuremap` の AST 抽出実証**
4. **pg-boss / BFF 認証 / 日本 B2B 認証・決済プリセット**（WorkOS / Cognito / Stripe / GMO-PG）
