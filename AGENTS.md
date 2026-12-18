# AGENTS.md

## Commands

- `pnpm verify` — 型チェック・`keel lint`・ユニット/API テスト・OpenAPI 検証を一括実行（完了報告前に必須）
- `pnpm verify:json` — `keel verify` の JSON 出力
- `pnpm lint:fix` — Biome フォーマット修正 + 全 Lint 実行
- `pnpm featuremap` — `featuremap.json` をコードから自動生成
- `pnpm qa:up` — Docker Postgres 起動 + `drizzle-kit push`
- `pnpm qa:reset` — DB 初期化 + シード投入
- `pnpm e2e` — Playwright E2E テスト実行

## Working Rules

1. **質問で止まらない**：仕様に曖昧さ・未記載の境界条件があっても、可逆な判断は人間に聞かず B2B 安全側デフォルト（`@keel/runtime` と `@keel/ui` の規約）に沿って自ら意思決定して実装を進める。
2. **仮決定の記録**：自ら決めた仕様・境界条件の判断は、最終報告の `## Assumptions` セクションに箇条書きで必ず明記する。
3. **ガードレールを迂回しない**：Lint / 型エラーを `@ts-ignore`・`eslint-disable`・設定変更で回避しない。すべて構造とコードで解決する。
4. **完了条件**：`pnpm verify` と `pnpm featuremap` を通過させ、変更箇所を実ブラウザ（または Playwright）で動作確認してから報告する。
5. **QA テスト改変禁止**：独立 QA Agent が作成したテストの assert を緩めて通すことは禁止。アプリ側のバグを直す。
