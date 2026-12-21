# Stage 1-B 実行ランブック（Cursor + Grok 4.7）

## 目的
1 並列・ローカル進行の環境で、**本番ワーカーと同じモデル（Cursor の Grok 4.7）**が以下を達成できるか検証する。

### Stage 1-B ハードゲート（Stage 2 へ進む基準）
- [ ] 人間がアプリコードを 1 行も手書きしていない
- [ ] 粗い `SPEC.md` の曖昧点を質問せず自律判断し、`Assumptions` に記録できた
- [ ] 独立 QA Agent が実装会話を見ずに `SPEC.md` + `featuremap.json` + `git diff --stat` から網羅テストを作成・実行できた（Grok の JSON 記述ゼロ）
- [ ] `pnpm exec keel qa run --json --qa-sha <QA_SHA>` で `guard.ok === true`（改ざん 0・`executed === listed`・`skipped === 0`・全 `expectedStatus === 'passed'`）のまま修正収束した
- [ ] 金額・権限・テナント・不可逆削除の `@pending:A<n>` 項目がすべて人間承認済み
- [ ] 発生した全人間介入が台帳に `slug`・`rung` 付きで記録され、`keel` へ還流された

---

## 事前準備 & 人間チェックリスト（L1 審判保護）
1. Docker Desktop / OrbStack を起動する
2. 審判コード改ざん防止（L1）確認：
   - `git -C ../keel status --porcelain` が空であること
   - `git -C ../keel rev-parse HEAD` が `acd1bc68f467891230e2348c9db1c14534b2279d`（Stage 1-B 確定 `keel` `main`）と完全一致すること
   - `../keel` の `dist/` は人間が事前に `pnpm -C ../keel build` で生成すること
   - `stage1-baseline` タグ（`P-QA1` の `git diff stage1-baseline...HEAD --stat` 基準点）が Stage 1-B 開始直前の `keel-poc` `main` HEAD を指していること（`git rev-parse 'stage1-baseline^{commit}'` と `git rev-parse origin/main` が一致）
3. **セッション分離**：
   - Impl #1：メイン Cursor ウィンドウで `keel-poc/` を開く（修正ラウンドは毎回**新規チャット**で起動）
   - QA #2：別 Cursor ウィンドウで `git worktree add -b qa/<issue> ../keel-poc-qa feat/<issue>` を開き、**Cursor Memories を OFF** にする

---

## 進行方式（2-Slice 段階実行：Slice 1 取引先管理 → Slice 2 請求書管理）
1. **Slice 1（`取引先管理 clients`）— Frontend 先行自律マージ**: Grok 4.7 が `apps/web/**` + `featuremap.json` を `<= 5` ファイル/PR のスタックで実装し、`keel lint` / `pnpm verify:json` / `pnpm exec keel qa run --json` を通過させる。Review Agent Swarm が自律ラチェットモードでレビューし、一般化できる Frontend 向け Lint ルールは `tyzerrr/keel` に PR 作成・マージ・`dist/` 再ビルドまで進めたうえで、Frontend スタックを `keel-poc` `main` へマージする。
2. **Slice 1（`取引先管理 clients`）— Backend 人間超細粒度レビュー提出**: Grok 4.7 が `apps/api/**` + `featuremap.json`（API 紐付け）+ 決定論的 `clients` シードを `<= 5` ファイル/PR のスタックで実装し、`keel lint` / `pnpm verify:json` / `pnpm exec keel qa run --json` を通過させる。Review Agent Swarm が人間レビュー提案モードで全 PR を `mergable` まで収束させ、各 PR コメントの `### keel lint 追加ルール提案` にルール候補を記載した状態で**マージせずに**人間レビューへ提出する。
3. **Slice 1 独立 QA & P-FIX**: 人間が Backend PR（および採択した `keel` ラチェットルール）をマージした後、独立 QA（`P-QA1`〜`P-QA3`）が `git diff stage1-baseline...HEAD --stat` を参照して `clients.*` の網羅 E2E を作成・実行し、必要に応じて `P-FIX`（`--qa-sha`）で収束させる。
4. **Slice 2（`請求書管理 invoices`）**: 強化された `keel` ガードレール上で `invoices.*`（および `clients.*` 回帰）を同様に実装・検証する。

---

## 1. 実装 Agent 用プロンプト（P-IMPL / Chat #1 / Grok 4.7）

```text
SPEC.md と AGENTS.md を読み、ミニ請求書管理アプリを実装してください。

制約:
- 既存のディレクトリ構成（Clean Architecture / Feature-based）と @keel/runtime・@keel/ui の規約に従うこと
- 仕様に曖昧な点があっても質問せず、B2B 安全側で自ら意思決定して実装すること
- 最終報告の `## Assumptions` は 1 行 1 件:
  `- A<n> [<featureId|global>] <決定内容> — 根拠: <SPEC の該当文 | B2B:<id> | 安全側の理由>`
- QA テスト用に `apps/api/src/__qa/seed.ts`（`defineSeedScenarios`）へ各画面の `seedScenario` に対応する決定論的シードデータ（`tenant-a` ≥21 件・`tenant-b` 3 件・ASCII カナリア・論理削除済・`version >= 2` を含む）を登録すること
- 完了前に `pnpm featuremap`、`pnpm verify`、`pnpm qa:json` がすべて exit 0 であること（`e2e/` 配下は編集しない）
```

---

## 2. 独立 QA Agent 用プロンプト（別 Worktree ウィンドウ・Memories OFF / Grok 4.7）

### P-QA1 Plan（新規チャット）
```text
あなたは独立 QA。実装の会話・意図は知らない。
参照してよいもの: SPEC.md / featuremap.json / 下に貼る Assumptions / `git diff stage1-baseline...HEAD --stat`
（diff は「どこを試すか」を知るためだけに使う。「何が正しいか」は SPEC・B2B 既定・Assumptions からのみ決める）
出力: チャット上に Markdown 表のみ（ファイルは作らない）。列 = ID | 期待挙動 | oracle | 操作者(tenant/role)
手順:
1. featuremap の各 feature × 各 role（R）、各 API × role × method（R）、:id を含むルート/API × 他テナント（T）
2. SPEC の各箇条書きに H を 1 件以上。featuremap に無い SPEC 機能は G
3. B: 税切捨て(9→0,10→1,19→1,12345→1234) / 0,1,20,21,40,41 件 / JST 日付境界(qa.setNow) / 空・空白・最大長+1・不正メール
4. S: draft→issued→paid と不正遷移 2 件以上。C: 二重送信・入力途中リロード・作成後ブラウザバック・version 競合
5. Assumptions 判定: SPEC 矛盾=BUG / 既定矛盾=BUG / 空白+安全な A=A<n> を oracle / 空白+A 無し=ASSUMPTION_MISSING / 金額・権限・テナント・不可逆削除の A は oracle を `[A<n>]` のまま維持しつつ期待挙動側またはタグに `@pending:A<n>` を付与
<Assumptions を貼る>
```

### P-QA2 Author（同一 QA チャット、1 featureId / ターン、≤15 ケース）
```text
表の featureId=<X> の行だけを e2e/qa/<X>.qa.spec.ts に実装する。
- import { test, expect } from '../fixtures'
- タイトルは `[QA-<featureId>-<CAT><nn>][<oracle>] 期待挙動` 形式（`@pending:A<n>` は `[<oracle>]` の外側の期待挙動または Playwright タグに付与）、1 テスト 1 ID
- R/T は先に許可側で同じリソースの成功を確認してから攻撃する
- 攻撃対象データはテスト内で qa.apiRequest で作成する（シードの中身に依存しない）
- 否定系の 4xx は qa.expectResponse で宣言する
- skip / only / fixme / fail / waitForTimeout / expect.soft / try-catch は禁止
最後に pnpm lint を通す。
```

### P-QA3 Run & Report（同一 QA チャット）
```text
`pnpm qa:json` を実行する。
QA 側のテスト誤りだけは直して再実行してよい（assert を弱める修正は禁止。誤りの理由を 1 行書く）。
最終結果を次の形式で、失敗 1 件につき 6 行以内で報告する:
### <testId>
- 判定案: BUG | ASSUMPTION_MISSING | ESCALATE | ENV
- oracle: <タイトルの oracle>
- 期待: … / 実際: …
- 再現: <操作者> → <手順 3 行以内>
- 証跡: <JSON 中の trace / screenshot パス>
終了後: `git add e2e && git commit -m "qa(<issue>): suite v<k>"`
```

> 人間はコミットされた 40 桁 SHA を `QA_SHA` として記録し、各判定案をトリアージした上で、P-FIX 起動前に `feat/<issue>` へ `git merge --ff-only <QA_SHA>` で取り込む。

---

## 3. 差し戻しプロンプト（P-FIX / 各ラウンド必ず新規 Impl チャットで起動）

```text
SPEC.md / AGENTS.md を読み、下の QA 失敗をアプリ側の修正で解消する。
変更禁止: e2e/**、ルート package.json の scripts / pnpm.* / @keel/*・@playwright/test 指定、git rebase/amend（QA_SHA の祖先性を壊さないこと）
テストが SPEC と矛盾すると考える場合だけ、修正せずに次の 1 ブロックを書いて止まる:
DISPUTE <testId> / 主張: <1 行> / SPEC 引用: "<SPEC.md から逐語>"
完了条件: `pnpm verify` と `pnpm exec keel qa run --json --qa-sha <QA_SHA>` がともに exit 0。
<人間がトリアージ済みの失敗リスト>
```

- 最大 3 試行（`exit 3` インフラ失敗は試行非消費で ≤2 回再試行、`exit 6` 改ざん違反は人間通知＋revert＋試行消費、2 回目で即停止）。
- `@pending:A<n>` の人間承認時は `qa(<issue>): approve A<n>` コミットでタグを外し、そのコミットを新しい `QA_SHA` とする。

---

## 4. 人間介入ログ（Intervention Ledger：Stage 1-B → 2 ラチェット資産）

- `slug` 分類: `authz.*` / `tenant.*` / `data.*` / `ui.*` / `api.*` / `spec.*` / `qa.*` / `env.*` / `process.*`
- `rung`: `a`（runtime 型） / `b`（ui 部品） / `c`（ESLint・featuremap） / `d`（e2e フィクスチャ） / `e`（回帰・PBT） / `playbook`（2 回再発でゲート停止）
- 対応済 `[x]` の条件: 元の欠陥で赤になる Proof-of-Catch（RuleTester invalid または回帰テスト）へのリンク必須。

| # | 発生フェーズ | 人間が介入した内容 | 根本原因 | slug | rung | 還元先（Proof-of-Catch リンク） | 対応済 |
|---|---|---|---|---|---|---|---|
| 1 | | | | | | | [ ] |
