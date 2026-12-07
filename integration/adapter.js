import { NakamaGame } from './nakama-sdk.js';
import { rules } from '../js/config.js';

export const gameCode = 'divide-break';
export const gameVersion = '1.0.0';
export const mode = 'survival';
export const bbsOrigin = 'https://bbs-aruka-proxy.seiya-shino.workers.dev';

export function resultData(game, milliseconds) {
  const correct = Math.min(game.correct, 10000);
  const wrong = Math.min(game.wrong, 10000 - correct);
  return Object.freeze({
    completed: true,
    score: Math.min(game.score, 100000000),
    question_count: correct + wrong,
    correct_count: correct,
    incorrect_count: wrong,
    duration_seconds: Math.min(Math.floor(milliseconds / 1000), 10000),
    difficulty: game.mode,
    mode,
    metadata: Object.freeze({
      completed_units: Math.min(game.kills, 10000),
      target_units: 0,
      course_completed: false,
      timeout_count: rules.lives - game.lives,
      final_level: game.level,
      max_combo: game.bestCombo
    })
  });
}

export class NakamaSession {
  #sdk;
  #returnUrl = null;
  #now;
  #runningSince = null;
  #elapsed = 0;
  #result;

  constructor(now = () => performance.now()) {
    this.#now = now;
    try {
      this.#sdk = NakamaGame.init({gameCode, gameVersion, allowedBbsOrigins: [bbsOrigin]});
      this.#returnUrl = this.#sdk.getReturnUrl();
      this.status = this.#sdk.isLinked ? 'ready' : 'standalone';
    } catch {
      this.status = 'invalid';
    }
  }

  get launchedFromBbs() { return this.#returnUrl !== null; }
  get returnUrl() { return this.#returnUrl; }

  async start() {
    if (this.status !== 'ready') return false;
    this.status = 'starting';
    try {
      await this.#sdk.start();
      if (this.status !== 'starting') return false;
      this.status = 'playing';
      return true;
    } catch {
      if (this.status === 'starting') this.status = 'startFailed';
      return false;
    }
  }

  resume() {
    if (this.status === 'playing' && this.#runningSince === null) this.#runningSince = this.#now();
  }

  pause() {
    if (this.#runningSince === null) return;
    this.#elapsed += this.#now() - this.#runningSince;
    this.#runningSince = null;
  }

  abandon() {
    this.pause();
    this.#result = undefined;
    this.#sdk = undefined;
    this.receipt = undefined;
    this.status = 'standalone';
  }

  finish(game) {
    if (this.status !== 'playing' || game.state !== 'ended') return null;
    this.pause();
    this.#result = resultData(game, this.#elapsed);
    this.status = 'pending';
    return this.send();
  }

  async send() {
    if (!['pending', 'retryable'].includes(this.status)) return;
    this.status = 'reporting';
    try {
      const receipt = await this.#sdk.complete(this.#result);
      if (this.status !== 'reporting') return;
      this.receipt = receipt;
      this.status = receipt?.ok === true ? 'recorded' : 'reportFailed';
    } catch (error) {
      if (this.status !== 'reporting') return;
      this.status = error?.retryable && this.#sdk.state === 'started' ? 'retryable' : 'reportFailed';
    }
  }
}

export function receiptLines(receipt) {
  if (receipt.test === true) return ['連携テスト成功', '学習記録・報酬の付与はありません。'];
  const eligible = receipt.reward_eligible === true;
  const lines = [
    eligible && receipt.criteria_met === true ? '学習達成' : '学習結果を記録しました',
    receipt.criteria_met === true ? '達成条件クリア' : '達成条件に届きませんでした',
    eligible ? '報酬対象' : '報酬対象外'
  ];
  const mission = receipt.mission;
  if (Number.isInteger(mission?.completed) && Number.isInteger(mission?.required)) {
    lines.push('今日のチャレンジ ' + mission.completed + ' / ' + mission.required);
  }
  const reward = receipt.reward;
  if (reward?.newly_unlocked === true) lines.push('限定スタンプを解禁しました');
  else if (typeof reward?.unlocked === 'boolean') lines.push(reward.unlocked ? '限定スタンプ解禁済み' : '限定スタンプ未解禁');
  return lines;
}
