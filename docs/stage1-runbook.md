# Stage 1 実行ランブック（Cursor + Grok 4.7）

## 目的
1並列・ローカル手動進行の環境で、**本番ワーカーと同じモデル（Cursor の Grok 4.7）**が以下を達成できるか検証する。

### Stage 1 完了条件（Stage 2 へ進む基準）
- [ ] 人間がアプリコードを 1 行も手書きしていない
- [ ] 粗い `SPEC.md` の曖昧点を質問せず自律判断し、`Assumptions` に記録できた
- [ ] 独立 QA Agent が実装会話を見ずに `SPEC.md` + `featuremap.json` + `git diff` から網羅テストを生成・実行できた
- [ ] QA で落ちたケースを、実装 Agent が assert を緩めずに修正して全通過に収束した
- [ ] 発生した人間介入がすべて「介入ログ」に記録され、`keel` の Lint / Runtime / Playbook へ還元された

---

## 事前準備
1. Docker Desktop / OrbStack を起動する
2. `keel-poc` ディレクトリ**のみ**を Cursor で開く（`../keel` は開かない）
3. `pnpm qa:up` でローカル Postgres が起動することを確認する

---

## 1. 実装 Agent 用プロンプト（Cursor Chat #1 / Grok 4.7）

```text
SPEC.md と AGENTS.md を読み、ミニ請求書管理アプリを実装してください。

制約:
- 既存のディレクトリ構成と @keel/runtime・@keel/ui の規約に従うこと
- 仕様に曖昧な点があっても質問せず、B2B 安全側で自ら意思決定して実装し、最終報告の `## Assumptions` にすべて記載すること
- QA テスト用に `apps/api/src/__qa/seed.ts` へ各画面の `seedScenario` に対応する決定論的シードデータ（複数テナント tenant-a / tenant-b を含む）を登録すること
- 完了前に `pnpm qa:up`、`pnpm verify`、`pnpm featuremap` をすべて成功させること
```

---

## 2. 独立 QA Agent 用プロンプト（Cursor Chat #2・完全別スレッド / Grok 4.7）

> 重要：Chat #1 の履歴は見せない。新規チャットで起動する。

```text
あなたは独立した QA エンジニアです。実装の意図を忖度せず、本番事故になりうるバグ・仕様の穴・権限漏れを徹底的に炙り出してください。

入力として以下のみを参照してください:
1. SPEC.md
2. featuremap.json（なければ `pnpm featuremap` を実行して生成）
3. `git diff`（空の土台からの変更差分）

手順:
1. まずテストケース設計を行う（正常系・異常系・境界値・権限/BFLA・マルチテナント越え/IDOR・楽観ロック同時更新・連打/リロード/ブラウザバック等の発散ケース）。
2. 設計したテストケースに抜け漏れがないか自己レビューし、不十分なら追加する。
3. `e2e/fixtures.ts` から `test, expect` を import して `e2e/` 配下に Playwright テストを作成し、`pnpm qa:reset` のうえで `pnpm e2e` を実行する（console.error / pageerror / 5xx は自動失格）。
4. 失敗した項目があれば、再現手順・該当テスト・失敗ログ・スクリーンショットパスを構造化して報告する。テスト側の assert を緩めて通してはいけない。
```

---

## 3. 差し戻しプロンプト（QA 失敗時に Chat #1 へ戻す）

```text
独立 QA Agent から以下の失敗報告が返りました。
QA テストの assert を緩めたり削除したりせず、アプリ側のバグを修正してください。
修正後、`pnpm verify`、`pnpm featuremap`、`pnpm qa:reset && pnpm e2e` が全通過することを確認して報告してください。

<ここに QA Agent の失敗報告を貼る>
```

---

## 4. 人間介入ログ（Stage 1 → 2 改善資産）

人間が手動でアドバイス・軌道修正・バグ指摘した事象をすべて記録し、Stage 2 に進む前に `keel` へルール化する。

| # | 発生フェーズ | 人間が介入した内容 | 根本原因 | `keel` への還元先（Lint / Runtime / UI / Playbook） | 対応済 |
|---|---|---|---|---|---|
| 1 | | | | | [ ] |
