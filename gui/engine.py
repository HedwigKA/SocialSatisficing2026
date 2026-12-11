"""
Instrumented simulation engine for SocialSatisficing2023 Web GUI.
Wraps the original paper modules (env.py, model.py, model_RS.py, model_Qshare.py)
without modifying them, capturing real-time formula traces for every step and episode.
"""

import os
import sys
import random
from copy import deepcopy
import numpy as np

# Ensure parent directory (SocialSatisficing2023-main) is on sys.path
REPO_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if REPO_DIR not in sys.path:
    sys.path.insert(0, REPO_DIR)

import env as paper_env
import model as paper_model
import model_RS as paper_model_RS
import model_Qshare as paper_model_Qshare

ACTION_NAMES = ["UP", "DOWN", "LEFT", "RIGHT"]
ACTION_ARROWS = ["↑", "↓", "←", "→"]

DEFAULT_PARAMS = {
    "social_satisficing": {
        "n_agent": 4,
        "lr": 0.1,
        "dr": 0.9,
        "aleph": 0.0,
        "tau_alpha": 0.1,
        "tau_gamma": 0.9,
        "eg_gamma": 0.9,
        "tg": 600,
        "max_episodes": 1000,
    },
    "grc": {
        "n_agent": 1,
        "lr": 0.1,
        "dr": 0.9,
        "aleph": 6.5,
        "tau_alpha": 0.1,
        "tau_gamma": 0.9,
        "eg_gamma": 0.9,
        "tg": 600,
        "max_episodes": 1000,
    },
    "rs_share": {
        "n_agent": 4,
        "lr": 0.1,
        "dr": 0.9,
        "aleph": 0.0,
        "tau_alpha": 0.1,
        "tau_gamma": 0.9,
        "eg_gamma": 0.9,
        "tg": 600,
        "max_episodes": 1000,
    },
    "q_share": {
        "n_agent": 4,
        "lr": 0.1,
        "dr": 0.9,
        "aleph": 0.0,
        "tau_alpha": 0.1,
        "tau_gamma": 0.9,
        "eg_gamma": 0.9,
        "tg": 600,
        "max_episodes": 1000,
    },
}

MAX_STEPS_GUARD = 2000


def _r(val, digits=5):
    return round(float(val), digits)


class SimulationEngine:
    def __init__(self, algorithm="social_satisficing", params=None, seed=None):
        self.algorithm = algorithm
        self.params = dict(DEFAULT_PARAMS.get(algorithm, DEFAULT_PARAMS["social_satisficing"]))
        if params:
            for k, v in params.items():
                if k in self.params and v is not None:
                    self.params[k] = v
        if self.algorithm == "grc":
            self.params["n_agent"] = 1
        self.seed = seed
        self.saved_comparisons = []
        self.reset(algorithm=self.algorithm, params=self.params, seed=self.seed, keep_comparisons=False)

    def reset(self, algorithm=None, params=None, seed=None, keep_comparisons=True):
        if algorithm is not None:
            self.algorithm = algorithm
            base = dict(DEFAULT_PARAMS.get(algorithm, DEFAULT_PARAMS["social_satisficing"]))
            if params:
                for k, v in params.items():
                    if k in base and v is not None:
                        base[k] = v
            self.params = base
        elif params is not None:
            for k, v in params.items():
                if k in self.params and v is not None:
                    self.params[k] = v

        # Clamp and sanitize parameters
        self.params["n_agent"] = 1 if self.algorithm == "grc" else max(1, min(16, int(self.params["n_agent"])))
        self.params["lr"] = max(0.001, min(1.0, float(self.params["lr"])))
        self.params["dr"] = max(0.0, min(0.999, float(self.params["dr"])))
        self.params["aleph"] = float(self.params["aleph"])
        self.params["tau_alpha"] = max(0.001, min(1.0, float(self.params["tau_alpha"])))
        self.params["tau_gamma"] = max(0.0, min(0.999, float(self.params["tau_gamma"])))
        self.params["eg_gamma"] = max(0.0, min(0.999, float(self.params["eg_gamma"])))
        self.params["tg"] = max(1, int(self.params["tg"]))
        self.params["max_episodes"] = max(1, min(5000, int(self.params["max_episodes"])))

        self.seed = seed
        if seed is not None and str(seed).strip() != "":
            s = int(seed)
            random.seed(s)
            np.random.seed(s)

        if not keep_comparisons:
            self.saved_comparisons = []

        self.env = paper_env.SuboptimaWorld(row=9, col=9, start=int(9 * 9 / 2))
        self.n_agent = self.params["n_agent"]
        self.players = []

        for _ in range(self.n_agent):
            if self.algorithm in ("social_satisficing", "grc"):
                ag = paper_model.GRC(
                    self.params["lr"],
                    self.params["dr"],
                    self.params["aleph"],
                    self.params["tau_alpha"],
                    self.params["tau_gamma"],
                    self.params["eg_gamma"],
                    self.env.num_state,
                    num_action=self.env.num_action,
                )
            elif self.algorithm == "rs_share":
                ag = paper_model_RS.RS(
                    self.params["lr"],
                    self.params["dr"],
                    self.params["aleph"],
                    self.params["tau_alpha"],
                    self.params["tau_gamma"],
                    self.env.num_state,
                    num_action=self.env.num_action,
                )
            elif self.algorithm == "q_share":
                ag = paper_model_Qshare.agent(
                    self.params["lr"],
                    self.params["dr"],
                    self.params["tg"],
                    self.env.num_state,
                    num_action=self.env.num_action,
                )
            else:
                raise ValueError(f"Unknown algorithm: {self.algorithm}")
            self.players.append(ag)

        self.current_episode = 0
        self.completed_episodes = 0
        self.episode_in_progress = False
        self.tick_in_episode = 0

        # Per-agent live episode state
        self.agent_states = [self.env.start_state for _ in range(self.n_agent)]
        self.agent_done = [False for _ in range(self.n_agent)]
        self.agent_steps = [0 for _ in range(self.n_agent)]
        self.agent_rewards = [0.0 for _ in range(self.n_agent)]
        self.agent_trails = [[self._state_to_rc(self.env.start_state)] for _ in range(self.n_agent)]
        self.agent_last_trace = [None for _ in range(self.n_agent)]
        self.agent_eg_trace = [None for _ in range(self.n_agent)]
        self.last_sharing_trace = None
        self.last_event = "initialized"

        # History for charts
        self.history = {
            "episodes": [],
            "rewards_per_agent": [[] for _ in range(self.n_agent)],
            "mean_reward": [],
            "max_reward": [],
            "eg_per_agent": [[] for _ in range(self.n_agent)],
            "rg": [],
            "eps": [],
            "steps_per_agent": [[] for _ in range(self.n_agent)],
            "mean_steps": [],
            "goal_counts": {str(g): 0 for g in range(1, 9)},
            "recent_goals": [],  # list of reward ints
        }

        self._begin_episode_state()

    def _state_to_rc(self, state):
        return [int(self.env.state_to_row(state)), int(self.env.state_to_col(state))]

    def _begin_episode_state(self):
        self.episode_in_progress = True
        self.tick_in_episode = 0
        self.agent_states = [deepcopy(self.env.start_state) for _ in range(self.n_agent)]
        self.agent_done = [False for _ in range(self.n_agent)]
        self.agent_steps = [0 for _ in range(self.n_agent)]
        self.agent_rewards = [0.0 for _ in range(self.n_agent)]
        self.agent_trails = [[self._state_to_rc(self.env.start_state)] for _ in range(self.n_agent)]
        self.agent_eg_trace = [None for _ in range(self.n_agent)]

    def _select_action_with_trace(self, agent_idx, current_state):
        ag = self.players[agent_idx]
        Q = ag.value_func.get_Q()
        q_vec = Q[current_state].copy()

        if self.algorithm in ("social_satisficing", "grc"):
            EG = float(ag.EG)
            RG = float(ag.RG)
            DG = float(min(EG - RG, 0.0))
            max_Q = float(np.max(q_vec))
            ref_local = float(max_Q - DG)
            tau_vec = ag.tau[current_state].copy()
            rs_vec = tau_vec * (q_vec - ref_local)
            max_rs = float(np.max(rs_vec))
            idx = np.where(rs_vec == max_rs)[0]
            action = int(random.choice(idx))

            trace = {
                "kind": "grc",
                "EG": _r(EG),
                "RG": _r(RG),
                "DG": _r(DG),
                "is_satisficed": bool(EG >= RG),
                "max_Q": _r(max_Q),
                "ref_local": _r(ref_local),
                "q_vec": [_r(x) for x in q_vec],
                "tau_vec": [_r(x) for x in tau_vec],
                "rs_vec": [_r(x) for x in rs_vec],
                "max_rs": _r(max_rs),
                "tied_actions": [int(x) for x in idx],
                "selected_action": action,
            }
            return action, trace

        elif self.algorithm == "rs_share":
            ref_local = float(ag.reference[current_state])
            tau_vec = ag.tau[current_state].copy()
            rs_vec = tau_vec * (q_vec - ref_local)
            max_rs = float(np.max(rs_vec))
            idx = np.where(rs_vec == max_rs)[0]
            action = int(random.choice(idx))

            trace = {
                "kind": "rs",
                "ref_local": _r(ref_local),
                "q_vec": [_r(x) for x in q_vec],
                "tau_vec": [_r(x) for x in tau_vec],
                "rs_vec": [_r(x) for x in rs_vec],
                "max_rs": _r(max_rs),
                "tied_actions": [int(x) for x in idx],
                "selected_action": action,
            }
            return action, trace

        elif self.algorithm == "q_share":
            tg = float(ag.policy.TG)
            eps = float(max(1.0 - (self.current_episode / tg), 0.0))
            u = float(np.random.random())
            max_Q = float(np.max(q_vec))
            idx = np.where(q_vec == max_Q)[0]
            if u < eps:
                action = int(random.randint(0, len(q_vec) - 1))
                mode = "explore"
            else:
                action = int(random.choice(idx))
                mode = "exploit"

            trace = {
                "kind": "eps_greedy",
                "TG": int(tg),
                "episode": int(self.current_episode),
                "eps": _r(eps),
                "rand_u": _r(u),
                "mode": mode,
                "q_vec": [_r(x) for x in q_vec],
                "max_Q": _r(max_Q),
                "tied_actions": [int(x) for x in idx],
                "selected_action": action,
            }
            return action, trace

        raise ValueError(f"Unsupported algorithm {self.algorithm}")

    def _update_agent_with_trace(self, agent_idx, s, a, reward, s_next):
        ag = self.players[agent_idx]
        vf = ag.value_func

        # 1. Exact Q-learning TD update (mirrors Q_learning.update_Q)
        q_old = float(vf.Q[s, a])
        max_q_next = float(np.max(vf.Q[s_next]))
        td = float(reward + vf.discount_rate * max_q_next - q_old)
        q_new = float(q_old + vf.learning_rate * td)
        vf.Q[s, a] = q_new

        q_trace = {
            "lr": _r(vf.learning_rate),
            "dr": _r(vf.discount_rate),
            "q_old": _r(q_old),
            "max_q_next": _r(max_q_next),
            "reward": _r(reward),
            "td": _r(td),
            "q_new": _r(q_new),
        }

        tau_trace = None
        if self.algorithm in ("social_satisficing", "grc", "rs_share"):
            # 2. Exact tau update (mirrors RS.update)
            max_next_q_after = float(np.max(vf.Q[s_next]))
            idx = np.where(vf.Q[s_next] == max_next_q_after)[0]
            action_up = int(random.choice(idx))

            tau_curr_old = float(ag.tau_current[s, a])
            tau_post_old = float(ag.tau_post[s, a])
            tau_old = float(ag.tau[s, a])
            tau_next_up = float(ag.tau[s_next, action_up])

            tau_curr_new = tau_curr_old + 1.0
            tau_post_delta = float(ag.tau_alpha * (ag.tau_gamma * tau_next_up - tau_post_old))
            tau_post_new = tau_post_old + tau_post_delta
            tau_new = tau_curr_new + tau_post_new

            ag.tau_current[s, a] = tau_curr_new
            ag.tau_post[s, a] = tau_post_new
            ag.tau[s, a] = tau_new

            tau_trace = {
                "tau_alpha": _r(ag.tau_alpha),
                "tau_gamma": _r(ag.tau_gamma),
                "action_up": action_up,
                "action_up_name": ACTION_NAMES[action_up],
                "tau_next_up": _r(tau_next_up),
                "tau_curr_old": _r(tau_curr_old),
                "tau_curr_new": _r(tau_curr_new),
                "tau_post_old": _r(tau_post_old),
                "tau_post_delta": _r(tau_post_delta),
                "tau_post_new": _r(tau_post_new),
                "tau_old": _r(tau_old),
                "tau_new": _r(tau_new),
            }

        return q_trace, tau_trace

    def _update_grc_end_episode_with_trace(self, agent_idx, reward):
        ag = self.players[agent_idx]
        eg_old = float(ag.EG)
        ng_old = float(ag.NG)
        gamma_g = float(ag.GRC_gamma)
        numerator = float(reward + gamma_g * (ng_old * eg_old))
        denominator = float(1.0 + gamma_g * ng_old)
        ag.update_GRC_params(reward)
        return {
            "agent_id": agent_idx,
            "reward": _r(reward),
            "gamma_g": _r(gamma_g),
            "EG_old": _r(eg_old),
            "NG_old": _r(ng_old),
            "numerator": _r(numerator),
            "denominator": _r(denominator),
            "EG_new": _r(ag.EG),
            "NG_new": _r(ag.NG),
        }

    def _finalize_episode(self):
        epi = self.current_episode

        # End-of-episode sharing across agents
        if self.algorithm == "social_satisficing":
            eg_list = [float(p.EG) for p in self.players]
            rg_old = float(self.players[0].RG)
            rg_new = float(max(eg_list))
            winner = int(np.argmax(eg_list))
            for p in self.players:
                p.update_GRC_reference(rg_new)
            self.last_sharing_trace = {
                "type": "social_satisficing",
                "episode": epi,
                "eg_list": [_r(x) for x in eg_list],
                "rg_old": _r(rg_old),
                "rg_new": _r(rg_new),
                "winner_agent": winner,
            }
        elif self.algorithm == "grc":
            self.last_sharing_trace = {
                "type": "grc_fixed",
                "episode": epi,
                "eg": _r(self.players[0].EG),
                "rg": _r(self.players[0].RG),
            }
        elif self.algorithm == "rs_share":
            start_s = self.env.start_state
            old_ref = self.players[0].reference.copy()
            per_agent_start_maxq = [_r(np.max(p.value_func.get_Q()[start_s])) for p in self.players]
            for p in self.players:
                p.share_RS(self.players)
            new_ref = self.players[0].reference.copy()
            changed = int(np.sum(np.abs(new_ref - old_ref) > 1e-12))
            self.last_sharing_trace = {
                "type": "rs_share",
                "episode": epi,
                "start_state": int(start_s),
                "per_agent_start_maxq": per_agent_start_maxq,
                "start_ref_old": _r(old_ref[start_s]),
                "start_ref_new": _r(new_ref[start_s]),
                "states_changed": changed,
            }
        elif self.algorithm == "q_share":
            start_s = self.env.start_state
            old_q = self.players[0].value_func.Q.copy()
            per_agent_start_q = [[_r(v) for v in p.value_func.Q[start_s]] for p in self.players]
            for p in self.players:
                p.share_Q(self.players)
            new_q = self.players[0].value_func.Q.copy()
            changed = int(np.sum(np.abs(new_q - old_q) > 1e-12))
            eps_val = max(1.0 - (epi / float(self.params["tg"])), 0.0)
            self.last_sharing_trace = {
                "type": "q_share",
                "episode": epi,
                "start_state": int(start_s),
                "per_agent_start_q": per_agent_start_q,
                "start_q_new": [_r(v) for v in new_q[start_s]],
                "cells_changed": changed,
                "eps": _r(eps_val),
            }

        # Record history
        self.history["episodes"].append(epi + 1)
        rewards = [float(r) for r in self.agent_rewards]
        steps = [int(s) for s in self.agent_steps]

        for i in range(self.n_agent):
            self.history["rewards_per_agent"][i].append(_r(rewards[i], 3))
            self.history["steps_per_agent"][i].append(steps[i])
            if self.algorithm in ("social_satisficing", "grc"):
                self.history["eg_per_agent"][i].append(_r(self.players[i].EG, 4))
            else:
                self.history["eg_per_agent"][i].append(None)

            g_int = int(round(rewards[i]))
            if 1 <= g_int <= 8:
                self.history["goal_counts"][str(g_int)] += 1
                self.history["recent_goals"].append(g_int)
                if len(self.history["recent_goals"]) > 200:
                    self.history["recent_goals"] = self.history["recent_goals"][-200:]

        self.history["mean_reward"].append(_r(float(np.mean(rewards)), 4))
        self.history["max_reward"].append(_r(float(np.max(rewards)), 4))
        self.history["mean_steps"].append(_r(float(np.mean(steps)), 2))

        if self.algorithm in ("social_satisficing", "grc"):
            self.history["rg"].append(_r(self.players[0].RG, 4))
        else:
            self.history["rg"].append(None)

        if self.algorithm == "q_share":
            eps_val = max(1.0 - (epi / float(self.params["tg"])), 0.0)
            self.history["eps"].append(_r(eps_val, 4))
        else:
            self.history["eps"].append(None)

        self.completed_episodes += 1
        self.current_episode += 1
        self.episode_in_progress = False
        self.last_event = "episode_finished"

    def step_tick(self):
        """Advance all unfinished agents by 1 step in the current episode."""
        if self.completed_episodes >= self.params["max_episodes"]:
            self.last_event = "max_episodes_reached"
            return False

        if not self.episode_in_progress:
            self._begin_episode_state()

        self.tick_in_episode += 1
        any_moved = False

        for i in range(self.n_agent):
            if self.agent_done[i]:
                continue
            any_moved = True
            s = self.agent_states[i]
            action, sel_trace = self._select_action_with_trace(i, s)
            s_next, reward, done = self.env.step(s, action)
            q_trace, tau_trace = self._update_agent_with_trace(i, s, action, reward, s_next)

            self.agent_states[i] = int(s_next)
            self.agent_steps[i] += 1
            self.agent_rewards[i] += float(reward)
            self.agent_trails[i].append(self._state_to_rc(s_next))

            hit_guard = self.agent_steps[i] >= MAX_STEPS_GUARD
            finished_now = bool(done or hit_guard)
            self.agent_done[i] = finished_now

            eg_trace = None
            if finished_now and self.algorithm in ("social_satisficing", "grc"):
                eg_trace = self._update_grc_end_episode_with_trace(i, float(reward))
                self.agent_eg_trace[i] = eg_trace

            self.agent_last_trace[i] = {
                "episode": self.current_episode + 1,
                "step": self.agent_steps[i],
                "agent_id": i,
                "state": int(s),
                "state_rc": self._state_to_rc(s),
                "action": action,
                "action_name": ACTION_NAMES[action],
                "action_arrow": ACTION_ARROWS[action],
                "next_state": int(s_next),
                "next_state_rc": self._state_to_rc(s_next),
                "reward": _r(reward),
                "done": finished_now,
                "selection": sel_trace,
                "q_update": q_trace,
                "tau_update": tau_trace,
                "eg_update": eg_trace,
            }

        if all(self.agent_done):
            self._finalize_episode()
        else:
            self.last_event = "step"

        return any_moved

    def run_episodes(self, count=1):
        """Finish current episode (if any) and run up to `count` full episodes."""
        count = max(1, min(1000, int(count)))
        ran = 0
        for _ in range(count):
            if self.completed_episodes >= self.params["max_episodes"]:
                break
            if not self.episode_in_progress:
                self._begin_episode_state()

            # Fast inner loop for bulk episodes; trace recorded on final episode or last step
            capture_full_trail = (ran == count - 1)
            for i in range(self.n_agent):
                if self.agent_done[i]:
                    continue
                while not self.agent_done[i]:
                    s = self.agent_states[i]
                    action, sel_trace = self._select_action_with_trace(i, s)
                    s_next, reward, done = self.env.step(s, action)
                    q_trace, tau_trace = self._update_agent_with_trace(i, s, action, reward, s_next)

                    self.agent_states[i] = int(s_next)
                    self.agent_steps[i] += 1
                    self.agent_rewards[i] += float(reward)
                    if capture_full_trail:
                        self.agent_trails[i].append(self._state_to_rc(s_next))

                    hit_guard = self.agent_steps[i] >= MAX_STEPS_GUARD
                    finished_now = bool(done or hit_guard)
                    self.agent_done[i] = finished_now

                    eg_trace = None
                    if finished_now and self.algorithm in ("social_satisficing", "grc"):
                        eg_trace = self._update_grc_end_episode_with_trace(i, float(reward))
                        self.agent_eg_trace[i] = eg_trace

                    if finished_now or capture_full_trail:
                        self.agent_last_trace[i] = {
                            "episode": self.current_episode + 1,
                            "step": self.agent_steps[i],
                            "agent_id": i,
                            "state": int(s),
                            "state_rc": self._state_to_rc(s),
                            "action": action,
                            "action_name": ACTION_NAMES[action],
                            "action_arrow": ACTION_ARROWS[action],
                            "next_state": int(s_next),
                            "next_state_rc": self._state_to_rc(s_next),
                            "reward": _r(reward),
                            "done": finished_now,
                            "selection": sel_trace,
                            "q_update": q_trace,
                            "tau_update": tau_trace,
                            "eg_update": eg_trace,
                        }

            self._finalize_episode()
            ran += 1
        return ran

    def save_current_to_comparison(self, label=None):
        if self.completed_episodes == 0:
            return None
        algo_names = {
            "social_satisficing": f"Social Satisficing ({self.n_agent} ag)",
            "grc": f"Single GRC (ℵ={self.params['aleph']})",
            "rs_share": f"RS-Share ({self.n_agent} ag)",
            "q_share": f"Q-Share ({self.n_agent} ag, TG={self.params['tg']})",
        }
        entry = {
            "id": len(self.saved_comparisons) + 1,
            "label": label or algo_names.get(self.algorithm, self.algorithm),
            "algorithm": self.algorithm,
            "params": dict(self.params),
            "episodes": list(self.history["episodes"]),
            "mean_reward": list(self.history["mean_reward"]),
            "max_reward": list(self.history["max_reward"]),
        }
        self.saved_comparisons.append(entry)
        return entry

    def run_multi_sim_batch(self, algorithm=None, params=None, n_sims=10, n_episodes=300, label=None):
        """Run an averaged multi-simulation batch (like paper experiments) and save to comparisons."""
        algo = algorithm or self.algorithm
        p = dict(DEFAULT_PARAMS.get(algo, DEFAULT_PARAMS["social_satisficing"]))
        if params:
            p.update(params)
        n_sims = max(1, min(50, int(n_sims)))
        n_episodes = max(10, min(1000, int(n_episodes)))
        p["max_episodes"] = n_episodes

        mean_acc = np.zeros(n_episodes, dtype=np.float64)
        max_acc = np.zeros(n_episodes, dtype=np.float64)

        temp_engine = SimulationEngine(algorithm=algo, params=p)
        for _ in range(n_sims):
            temp_engine.reset(algorithm=algo, params=p, keep_comparisons=False)
            temp_engine.run_episodes(n_episodes)
            mean_acc += np.array(temp_engine.history["mean_reward"], dtype=np.float64)
            max_acc += np.array(temp_engine.history["max_reward"], dtype=np.float64)

        mean_curve = [_r(x, 4) for x in (mean_acc / n_sims)]
        max_curve = [_r(x, 4) for x in (max_acc / n_sims)]

        algo_names = {
            "social_satisficing": f"Social Satisficing ({temp_engine.n_agent} ag, avg {n_sims}x)",
            "grc": f"Single GRC (ℵ={temp_engine.params['aleph']}, avg {n_sims}x)",
            "rs_share": f"RS-Share ({temp_engine.n_agent} ag, avg {n_sims}x)",
            "q_share": f"Q-Share ({temp_engine.n_agent} ag, TG={temp_engine.params['tg']}, avg {n_sims}x)",
        }
        entry = {
            "id": len(self.saved_comparisons) + 1,
            "label": label or algo_names.get(algo, algo),
            "algorithm": algo,
            "params": dict(temp_engine.params),
            "n_sims": n_sims,
            "episodes": list(range(1, n_episodes + 1)),
            "mean_reward": mean_curve,
            "max_reward": max_curve,
        }
        self.saved_comparisons.append(entry)
        return entry

    def clear_comparisons(self):
        self.saved_comparisons = []

    def _compute_agent_grids(self, agent_idx):
        ag = self.players[agent_idx]
        Q = ag.value_func.get_Q()
        q_max_grid = np.max(Q, axis=1).reshape(9, 9)

        if self.algorithm in ("social_satisficing", "grc", "rs_share"):
            tau_sum_grid = np.sum(ag.tau, axis=1).reshape(9, 9)
        else:
            tau_sum_grid = np.zeros((9, 9))

        policy_q_mask = []
        policy_rs_mask = []
        dg = min(float(ag.EG) - float(ag.RG), 0.0) if self.algorithm in ("social_satisficing", "grc") else 0.0

        for s in range(self.env.num_state):
            row_q = Q[s]
            max_q = float(np.max(row_q))
            if np.allclose(row_q, 0.0):
                q_mask = 0
            else:
                q_mask = 0
                for a in range(4):
                    if abs(float(row_q[a]) - max_q) <= 1e-12:
                        q_mask |= (1 << a)
            policy_q_mask.append(q_mask)

            if self.algorithm in ("social_satisficing", "grc"):
                ref_local = max_q - dg
                rs_vals = ag.tau[s] * (row_q - ref_local)
                max_rs = float(np.max(rs_vals))
                rs_mask = 0
                for a in range(4):
                    if abs(float(rs_vals[a]) - max_rs) <= 1e-12:
                        rs_mask |= (1 << a)
                policy_rs_mask.append(rs_mask)
            elif self.algorithm == "rs_share":
                ref_local = float(ag.reference[s])
                rs_vals = ag.tau[s] * (row_q - ref_local)
                max_rs = float(np.max(rs_vals))
                rs_mask = 0
                for a in range(4):
                    if abs(float(rs_vals[a]) - max_rs) <= 1e-12:
                        rs_mask |= (1 << a)
                policy_rs_mask.append(rs_mask)
            else:
                # Q-share uses greedy argmax Q (when exploiting)
                policy_rs_mask.append(q_mask)

        return {
            "q_max": [[_r(v, 3) for v in row] for row in q_max_grid.tolist()],
            "tau_sum": [[_r(v, 2) for v in row] for row in tau_sum_grid.tolist()],
            "policy_q_mask": np.array(policy_q_mask, dtype=int).reshape(9, 9).tolist(),
            "policy_rs_mask": np.array(policy_rs_mask, dtype=int).reshape(9, 9).tolist(),
        }

    def get_state(self, inspect_agent=0, inspect_cell=None):
        inspect_agent = max(0, min(self.n_agent - 1, int(inspect_agent)))
        ag = self.players[inspect_agent]
        Q = ag.value_func.get_Q()

        per_agent_grids = [self._compute_agent_grids(i) for i in range(self.n_agent)]

        # Build inspected cell detail
        if inspect_cell is None:
            cell_s = self.agent_states[inspect_agent]
        else:
            cell_s = max(0, min(self.env.num_state - 1, int(inspect_cell)))

        cell_q = [_r(x, 5) for x in Q[cell_s]]
        cell_info = {
            "state": cell_s,
            "rc": self._state_to_rc(cell_s),
            "reward": _r(self.env.world[self.env.state_to_row(cell_s), self.env.state_to_col(cell_s)], 1),
            "Q": cell_q,
        }

        if self.algorithm in ("social_satisficing", "grc"):
            dg = min(float(ag.EG) - float(ag.RG), 0.0)
            ref_local = float(np.max(Q[cell_s])) - dg
            rs_vals = ag.tau[cell_s] * (Q[cell_s] - ref_local)
            cell_info.update({
                "tau": [_r(x, 4) for x in ag.tau[cell_s]],
                "tau_current": [_r(x, 4) for x in ag.tau_current[cell_s]],
                "tau_post": [_r(x, 4) for x in ag.tau_post[cell_s]],
                "ref_local": _r(ref_local, 5),
                "RS": [_r(x, 5) for x in rs_vals],
            })
        elif self.algorithm == "rs_share":
            ref_local = float(ag.reference[cell_s])
            rs_vals = ag.tau[cell_s] * (Q[cell_s] - ref_local)
            cell_info.update({
                "tau": [_r(x, 4) for x in ag.tau[cell_s]],
                "tau_current": [_r(x, 4) for x in ag.tau_current[cell_s]],
                "tau_post": [_r(x, 4) for x in ag.tau_post[cell_s]],
                "ref_local": _r(ref_local, 5),
                "RS": [_r(x, 5) for x in rs_vals],
            })

        # Cross-agent comparison for this exact inspected cell
        cr, cc = self._state_to_rc(cell_s)
        cell_across_agents = []
        for i in range(self.n_agent):
            pi = self.players[i]
            qi = pi.value_func.get_Q()[cell_s]
            item = {
                "agent_id": i,
                "max_Q": _r(float(np.max(qi)), 4),
                "policy_q_mask": per_agent_grids[i]["policy_q_mask"][cr][cc],
                "policy_rs_mask": per_agent_grids[i]["policy_rs_mask"][cr][cc],
            }
            if self.algorithm in ("social_satisficing", "grc", "rs_share"):
                item["tau_sum"] = _r(float(np.sum(pi.tau[cell_s])), 2)
            cell_across_agents.append(item)
        cell_info["across_agents"] = cell_across_agents

        agents_summary = []
        for i in range(self.n_agent):
            p = self.players[i]
            info = {
                "id": i,
                "state": int(self.agent_states[i]),
                "rc": self._state_to_rc(self.agent_states[i]),
                "done": bool(self.agent_done[i]),
                "steps": int(self.agent_steps[i]),
                "reward": _r(self.agent_rewards[i], 2),
                "trail": self.agent_trails[i][-80:],
                "last_trace": self.agent_last_trace[i],
                "eg_trace": self.agent_eg_trace[i],
                "grids": per_agent_grids[i],
            }
            if self.algorithm in ("social_satisficing", "grc"):
                info["EG"] = _r(p.EG, 5)
                info["RG"] = _r(p.RG, 5)
                info["NG"] = _r(p.NG, 4)
                info["DG"] = _r(min(float(p.EG) - float(p.RG), 0.0), 5)
                info["satisficed"] = bool(p.EG >= p.RG)
            elif self.algorithm == "q_share":
                info["eps"] = _r(max(1.0 - (self.current_episode / float(self.params["tg"])), 0.0), 4)
            agents_summary.append(info)

        return {
            "algorithm": self.algorithm,
            "params": self.params,
            "current_episode": self.current_episode + (1 if self.episode_in_progress else 0),
            "completed_episodes": self.completed_episodes,
            "episode_in_progress": self.episode_in_progress,
            "tick_in_episode": self.tick_in_episode,
            "last_event": self.last_event,
            "world": self.env.world.tolist(),
            "start_rc": self._state_to_rc(self.env.start_state),
            "inspect_agent": inspect_agent,
            "agents": agents_summary,
            "grids": per_agent_grids[inspect_agent],
            "cell_detail": cell_info,
            "sharing_trace": self.last_sharing_trace,
            "history": self.history,
            "comparisons": self.saved_comparisons,
        }
