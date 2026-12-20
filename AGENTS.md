# AGENTS.md

## Commands

- `pnpm verify` — 型チェック・`keel lint`・ユニット/API テスト・OpenAPI 検証・`featuremap --check` を一括実行（完了報告前に必須）
- `pnpm verify:json` — `keel verify` の純粋 JSON 出力（各チェック末尾 4KB 切り詰め）
- `pnpm lint:fix` — Biome フォーマット修正 + 全 Lint 実行
- `pnpm featuremap` — `featuremap.json` をコードから AST 自動生成
- `pnpm qa` / `pnpm qa:json` — `keel qa run [--json]`（隔離 `keel_qa` DB・`vite preview`・Playwright・改ざんガード一括実行）
- `pnpm qa:up` / `pnpm qa:reset` / `pnpm qa:down` — 開発用 Docker Postgres 管理

## Working Rules

1. **質問で止まらない**：仕様に曖昧さ・未記載の境界条件があっても、可逆な判断は人間に聞かず B2B 安全側デフォルト（`@keel/runtime` と `@keel/ui` の規約）に沿って自ら意思決定して実装を進める。
2. **仮決定の記録**：自ら決めた仕様・境界条件の判断は、最終報告の `## Assumptions` セクションに 1 行 1 件（`- A<n> [<featureId|global>] <決定内容> — 根拠: <SPEC の該当文 | B2B:<id> | 安全側の理由>`）で必ず明記する。
3. **ガードレールを迂回しない**：Lint / 型エラーを `@ts-ignore`・`eslint-disable`・`as`・`throw`・設定変更で回避しない。すべて構造とコードで解決する。
4. **完了条件**：`pnpm featuremap`、`pnpm verify`、`pnpm qa:json` をすべて exit 0 で通過させてから報告する。
5. **QA テスト改変禁止**：独立 QA Agent が確定した `e2e/**` やルート `package.json` の `scripts`・`pnpm.*`・`@keel/*` 指定を変更・弱体化せず、アプリ側のバグを直す。仕様矛盾がある場合はテストを編集せず `DISPUTE` を出力して停止する。
6. **ベースライン回帰契約を維持する**：シェル／スモークのアンカー（`shell.tenant-select`・`shell.role-select`・`home.health-status`）と `default` シードシナリオは凍結済み `e2e/smoke.spec.ts` の回帰契約、`apps/api/src/__qa/seed.ts` の `default`・`empty` 両シードシナリオは `apps/api/src/__qa/seed.test.ts`（および `@keel/runtime` の `validateSeedManifest`）の回帰契約の一部である。取引先・請求書の機能やシードシナリオを追加しても、これらを削除・改名せず、動作する状態のまま共存させる。
