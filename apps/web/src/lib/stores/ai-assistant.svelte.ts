import { browser } from '$app/environment';
import { settings } from './settings.svelte';
import { aiSecrets, CUSTOM_PROVIDER_PRESETS } from './ai-secrets.svelte';
import { garden } from './garden.svelte';
import { ui } from './ui.svelte';
import type { Task, FinanceRecord, Harvest } from '$lib/types/garden';

const AUDIT_STORAGE_KEY = 'gardenos:ai-audit-log';
const MAX_AUDIT_ENTRIES = 50;
const PLACEHOLDER_BDGO_URL = 'https://ai.bitdigo.example';

export type AiProposalTool = 'propose_add_task' | 'propose_record_finance' | 'propose_log_harvest';
export type AiProposalStatus = 'pending' | 'approved' | 'rejected';

export interface AiTaskProposal {
	id: string;
	tool: 'propose_add_task';
	command: 'AddTask';
	title: string;
	summary: string;
	payload: Omit<Task, 'id'>;
	status: AiProposalStatus;
	decidedAt?: string;
}

export interface AiFinanceProposal {
	id: string;
	tool: 'propose_record_finance';
	command: 'AddFinance';
	title: string;
	summary: string;
	payload: Omit<FinanceRecord, 'id'>;
	status: AiProposalStatus;
	decidedAt?: string;
}

export interface AiHarvestProposal {
	id: string;
	tool: 'propose_log_harvest';
	command: 'AddHarvest';
	title: string;
	summary: string;
	payload: Omit<Harvest, 'id'>;
	status: AiProposalStatus;
	decidedAt?: string;
}

export type AiProposal = AiTaskProposal | AiFinanceProposal | AiHarvestProposal;

export interface AiToolTrace {
	tool: string;
	scope: string;
	summary: string;
}

export interface AiChatMessage {
	id: string;
	role: 'user' | 'assistant';
	content: string;
	createdAt: string;
	source?: 'bdgo' | 'custom' | 'local-offline';
	toolTraces?: AiToolTrace[];
	proposals?: AiProposal[];
}

export interface AiAuditEntry {
	id: string;
	timestamp: string;
	tool: AiProposalTool;
	command: string;
	summary: string;
	decision: 'approved' | 'rejected';
	mode: 'bdgo' | 'custom' | 'local-offline';
}

export interface ConnectionTestResult {
	ok: boolean;
	status:
		| 'connected'
		| 'invalid_key'
		| 'cors_blocked'
		| 'unreachable'
		| 'missing_key'
		| 'placeholder_url';
	message: string;
	latencyMs?: number;
}

let msgSeq = 0;
const makeId = (prefix: string) =>
	`${prefix}_${Date.now().toString(36)}_${(msgSeq++).toString(36)}`;

function todayIso(): string {
	return new Date().toISOString().slice(0, 10);
}

function tomorrowIso(): string {
	const d = new Date();
	d.setDate(d.getDate() + 1);
	return d.toISOString().slice(0, 10);
}

/** Build a compact, strictly privacy-scoped summary of local farm state. */
export function buildScopedFarmContext(): {
	contextText: string;
	traces: AiToolTrace[];
	counts: {
		plots: number;
		crops: number;
		plantings: number;
		harvests: number;
		tasksOpen: number;
		livestockCount: number;
		financeIncome: number;
		financeExpense: number;
	};
} {
	const ai = settings.value.ai;
	const privacy = ai.privacy;
	const traces: AiToolTrace[] = [];
	const lines: string[] = [];

	const counts = {
		plots: 0,
		crops: 0,
		plantings: 0,
		harvests: 0,
		tasksOpen: 0,
		livestockCount: 0,
		financeIncome: 0,
		financeExpense: 0
	};

	lines.push(
		`Farm: ${garden.state.farm.name || 'My Garden'} (${settings.value.locale.unitSystem}, ${settings.value.locale.currency}, locale=${settings.value.locale.lang})`
	);

	if (!ai.safety.allowLocalReadTools) {
		lines.push('Local farm read tools are disabled by user safety settings.');
		traces.push({
			tool: 'local_read_guard',
			scope: 'safety',
			summary: 'Skipped local farm reads (allowLocalReadTools = false)'
		});
		return { contextText: lines.join('\n'), traces, counts };
	}

	if (privacy.sharePlotsAndCrops) {
		counts.plots = garden.state.plots.length;
		counts.crops = garden.state.crops.length;
		counts.plantings = garden.state.plantings.filter((p) => p.stage !== 'harvested').length;
		counts.tasksOpen = garden.state.tasks.filter((t) => t.status !== 'done').length;

		const plotNames = garden.state.plots
			.slice(0, 5)
			.map((p) => `${p.name} (${p.area}${p.areaUnit})`)
			.join(', ');
		const activePlantings = garden.state.plantings
			.filter((p) => p.stage !== 'harvested')
			.slice(0, 5)
			.map((p) => {
				const crop = garden.state.crops.find((c) => c.id === p.cropId)?.name ?? 'Crop';
				return `${crop} [${p.stage}]`;
			})
			.join(', ');

		lines.push(
			`Plots & Crops: ${counts.plots} plots (${plotNames || 'none'}), ${counts.crops} crop varieties, ${counts.plantings} active plantings (${activePlantings || 'none'}), ${counts.tasksOpen} open tasks.`
		);
		traces.push({
			tool: 'read_plots_and_crops',
			scope: 'sharePlotsAndCrops',
			summary: `${counts.plots} plots, ${counts.crops} crops, ${counts.plantings} active plantings, ${counts.tasksOpen} open tasks`
		});
	} else {
		lines.push('Plots & Crops: hidden by privacy scope.');
	}

	if (privacy.shareHarvests) {
		counts.harvests = garden.state.harvests.length;
		const totalKg = garden.state.harvests
			.filter((h) => h.unit === 'kg')
			.reduce((sum, h) => sum + h.quantity, 0);
		lines.push(
			`Harvests: ${counts.harvests} harvest logs (${totalKg.toFixed(1)} kg recorded in kg).`
		);
		traces.push({
			tool: 'read_harvests',
			scope: 'shareHarvests',
			summary: `${counts.harvests} harvest entries (${totalKg.toFixed(1)} kg)`
		});
	} else {
		lines.push('Harvests: hidden by privacy scope.');
	}

	if (privacy.shareLivestock) {
		const activeAnimals = garden.state.livestock.filter((l) => l.status === 'active');
		counts.livestockCount = activeAnimals.reduce((sum, l) => sum + l.count, 0);
		lines.push(
			`Livestock: ${activeAnimals.length} active groups (${counts.livestockCount} head total).`
		);
		traces.push({
			tool: 'read_livestock',
			scope: 'shareLivestock',
			summary: `${activeAnimals.length} groups, ${counts.livestockCount} head`
		});
	} else {
		lines.push('Livestock: hidden by privacy scope.');
	}

	if (privacy.shareFinance) {
		counts.financeIncome = garden.state.finance
			.filter((f) => f.type === 'income')
			.reduce((sum, f) => sum + f.amount, 0);
		counts.financeExpense = garden.state.finance
			.filter((f) => f.type === 'expense')
			.reduce((sum, f) => sum + f.amount, 0);
		const net = counts.financeIncome - counts.financeExpense;
		lines.push(
			`Finance: Income ${counts.financeIncome.toFixed(2)} ${settings.value.locale.currency}, Expenses ${counts.financeExpense.toFixed(2)} ${settings.value.locale.currency}, Net ${net.toFixed(2)} ${settings.value.locale.currency}.`
		);
		traces.push({
			tool: 'read_finance',
			scope: 'shareFinance',
			summary: `Income ${counts.financeIncome.toFixed(2)}, Expense ${counts.financeExpense.toFixed(2)}`
		});
	} else {
		lines.push('Finance: hidden by privacy scope.');
	}

	if (privacy.shareSalesCustomers) {
		lines.push('Sales & Customers scope enabled (compact summary mode).');
		traces.push({
			tool: 'read_sales_scope',
			scope: 'shareSalesCustomers',
			summary: 'Sales/customer scope allowed'
		});
	} else {
		lines.push('Sales & Customers: hidden by privacy scope.');
	}

	return { contextText: lines.join('\n'), traces, counts };
}

/** Detect write intents and build safe, human-approved GardenCommand proposals. */
function detectWriteProposal(prompt: string): AiProposal | null {
	if (!settings.value.ai.safety.allowProposeWriteTools) return null;
	const lower = prompt.toLowerCase();

	// 1. Expense / Income / Finance intent
	if (
		/\b(expense|spend|spent|cost|bought|purchase|income|revenue|finance|record an expense|log expense)\b/.test(
			lower
		)
	) {
		const isIncome = /\b(income|sold|sale|revenue|earned)\b/.test(lower);
		const amountMatch = prompt.match(/(\d+(?:\.\d{1,2})?)/);
		const amount = amountMatch ? Math.max(0.01, Number(amountMatch[1])) : 25;
		const currency = settings.value.locale.currency || 'USD';
		const category = isIncome
			? 'harvestSale'
			: lower.includes('seed')
				? 'seeds'
				: lower.includes('fertil')
					? 'fertilizer'
					: lower.includes('water') || lower.includes('irrig')
						? 'utilities'
						: lower.includes('feed')
							? 'livestock'
							: 'supplies';
		const desc = prompt.trim().length > 6 ? prompt.trim() : 'Farm supply expense';

		return {
			id: makeId('prop'),
			tool: 'propose_record_finance',
			command: 'AddFinance',
			title: isIncome ? 'Record Farm Income' : 'Record Farm Expense',
			summary: `${isIncome ? 'Income' : 'Expense'}: ${amount} ${currency} (${category})`,
			payload: {
				type: isIncome ? 'income' : 'expense',
				category,
				amount,
				currency,
				date: todayIso(),
				description: desc,
				sourceType: 'ai_copilot'
			},
			status: 'pending'
		};
	}

	// 2. Harvest intent
	if (/\b(harvest|picked|yield|log a harvest|record harvest)\b/.test(lower)) {
		const qtyMatch = prompt.match(/(\d+(?:\.\d{1,2})?)/);
		const quantity = qtyMatch ? Math.max(0.1, Number(qtyMatch[1])) : 5;
		const activePlanting =
			garden.state.plantings.find((p) => p.stage !== 'harvested') ?? garden.state.plantings[0];

		if (activePlanting) {
			const cropName =
				garden.state.crops.find((c) => c.id === activePlanting.cropId)?.name ?? 'Active crop';
			return {
				id: makeId('prop'),
				tool: 'propose_log_harvest',
				command: 'AddHarvest',
				title: `Log Harvest (${cropName})`,
				summary: `${quantity} kg · Grade A · ${cropName}`,
				payload: {
					plantingId: activePlanting.id,
					cropId: activePlanting.cropId,
					plotId: activePlanting.plotId,
					quantity,
					unit: 'kg',
					quality: 'A',
					harvestedAt: todayIso(),
					notes: 'Drafted by GardenOS AI Copilot'
				},
				status: 'pending'
			};
		}

		// No active planting yet -> propose a harvest prep task instead
		return {
			id: makeId('prop'),
			tool: 'propose_add_task',
			command: 'AddTask',
			title: 'Create Harvest Preparation Task',
			summary: 'Check mature beds & prepare harvest crates',
			payload: {
				title: 'Inspect beds and prepare for harvest',
				description: 'No active planting was linked yet. Review ready crops and log yield.',
				status: 'todo',
				priority: 'medium',
				dueAt: todayIso(),
				category: 'harvest'
			},
			status: 'pending'
		};
	}

	// 3. Task / Watering / Todo intent
	if (
		/\b(task|todo|remind|water|watering|irrigate|fertilize|weed|prune|spray|draft a|schedule)\b/.test(
			lower
		)
	) {
		const isWater = /\b(water|watering|irrigate|irrigation)\b/.test(lower);
		const isPest = /\b(pest|spray|bug|insect|disease)\b/.test(lower);
		const isPlant = /\b(plant|seed|sow|transplant)\b/.test(lower);
		const firstPlot = garden.state.plots[0];

		const category: Task['category'] = isWater
			? 'irrigation'
			: isPest
				? 'pest'
				: isPlant
					? 'planting'
					: 'maintenance';

		const title = isWater
			? `Water ${firstPlot ? firstPlot.name : 'garden beds'} (morning cycle)`
			: isPest
				? `Inspect ${firstPlot ? firstPlot.name : 'crops'} for pests`
				: prompt.trim().slice(0, 72);

		return {
			id: makeId('prop'),
			tool: 'propose_add_task',
			command: 'AddTask',
			title: 'Create Farm Task',
			summary: `${title} · Due ${tomorrowIso()}`,
			payload: {
				title,
				description: `Drafted from prompt: "${prompt.trim()}"`,
				status: 'todo',
				priority: isWater || isPest ? 'high' : 'medium',
				dueAt: tomorrowIso(),
				plotId: firstPlot?.id,
				category
			},
			status: 'pending'
		};
	}

	return null;
}

/** Offline local-assistant response builder so Copilot works out of the box with zero setup. */
function buildLocalOfflineReply(
	prompt: string,
	scoped: ReturnType<typeof buildScopedFarmContext>,
	proposal: AiProposal | null,
	fallbackReason?: string
): string {
	const parts: string[] = [];
	const lower = prompt.toLowerCase();

	if (fallbackReason) {
		parts.push(`*(Offline Local Assistant — ${fallbackReason})*`);
	}

	if (proposal) {
		parts.push(
			`I prepared a **${proposal.title}** proposal below. Nothing has been changed in your farm yet — review the exact command payload and click **Approve & Apply** or **Reject**.`
		);
		return parts.join('\n\n');
	}

	if (/\b(summar|overview|status|farm|report|what'?s growing|hello|hi)\b/.test(lower)) {
		const { counts } = scoped;
		const p = settings.value.ai.privacy;
		const bullets: string[] = [];

		if (p.sharePlotsAndCrops) {
			bullets.push(
				`• **Plots & Crops:** ${counts.plots} plots, ${counts.crops} crop varieties, ${counts.plantings} active plantings, ${counts.tasksOpen} open tasks.`
			);
		} else {
			bullets.push(`• **Plots & Crops:** Private (enable in Settings → AI Assistant to share).`);
		}

		if (p.shareHarvests) {
			bullets.push(`• **Harvests:** ${counts.harvests} recorded harvest entries.`);
		}

		if (p.shareLivestock) {
			bullets.push(`• **Livestock:** ${counts.livestockCount} active animals/head.`);
		}

		if (p.shareFinance) {
			const net = counts.financeIncome - counts.financeExpense;
			bullets.push(
				`• **Finance:** Income ${counts.financeIncome.toFixed(2)} / Expense ${counts.financeExpense.toFixed(2)} / Net ${net.toFixed(2)} ${settings.value.locale.currency}.`
			);
		}

		parts.push(
			`Here is your privacy-scoped farm summary for **${garden.state.farm.name || 'My Garden'}**:\n\n${bullets.join('\n')}`
		);
		parts.push(
			`Ask me to *"Draft a watering task"*, *"Log a harvest"*, or *"Record an expense of 30 for seeds"* and I will prepare an approval card for you.`
		);
		return parts.join('\n\n');
	}

	parts.push(
		`I can summarize your farm using your enabled privacy scopes, or draft safe actions for your approval (like tasks, harvests, or expenses).`
	);
	parts.push(`Current scoped context:\n${scoped.contextText}`);
	return parts.join('\n\n');
}

class AiAssistantStore {
	open = $state(false);
	busy = $state(false);
	messages = $state<AiChatMessage[]>([]);
	auditLog = $state<AiAuditEntry[]>([]);

	loadAuditLog() {
		if (!browser) return;
		try {
			const raw = window.localStorage.getItem(AUDIT_STORAGE_KEY);
			if (!raw) return;
			const parsed = JSON.parse(raw);
			if (Array.isArray(parsed)) {
				this.auditLog = parsed.slice(0, MAX_AUDIT_ENTRIES);
			}
		} catch {
			/* ignore corrupt audit log */
		}
	}

	private saveAuditLog() {
		if (!browser) return;
		try {
			window.localStorage.setItem(
				AUDIT_STORAGE_KEY,
				JSON.stringify(this.auditLog.slice(0, MAX_AUDIT_ENTRIES))
			);
		} catch {
			/* ignore unavailable storage */
		}
	}

	clearAuditLog() {
		this.auditLog = [];
		if (browser) {
			try {
				window.localStorage.removeItem(AUDIT_STORAGE_KEY);
			} catch {
				/* ignore */
			}
		}
	}

	toggleDrawer(next?: boolean) {
		this.open = next ?? !this.open;
	}

	clearChat() {
		this.messages = [];
	}

	/** Explicit Human-in-the-Loop approval: ONLY path that dispatches AI proposals to garden store. */
	approveProposal(messageId: string, proposalId: string) {
		const msg = this.messages.find((m) => m.id === messageId);
		const prop = msg?.proposals?.find((p) => p.id === proposalId);
		if (!msg || !prop || prop.status !== 'pending') return;

		if (prop.tool === 'propose_add_task') {
			garden.addTask(prop.payload);
		} else if (prop.tool === 'propose_record_finance') {
			garden.addFinance(prop.payload);
		} else if (prop.tool === 'propose_log_harvest') {
			garden.addHarvest(prop.payload);
		}

		const now = new Date().toISOString();
		prop.status = 'approved';
		prop.decidedAt = now;

		this.auditLog = [
			{
				id: makeId('aud'),
				timestamp: now,
				tool: prop.tool,
				command: prop.command,
				summary: prop.summary,
				decision: 'approved' as const,
				mode: msg.source ?? 'local-offline'
			},
			...this.auditLog
		].slice(0, MAX_AUDIT_ENTRIES);
		this.saveAuditLog();

		ui.toast({ title: `Applied: ${prop.title}` });
	}

	/** Explicit Human-in-the-Loop rejection: cancels without mutating farm state. */
	rejectProposal(messageId: string, proposalId: string) {
		const msg = this.messages.find((m) => m.id === messageId);
		const prop = msg?.proposals?.find((p) => p.id === proposalId);
		if (!msg || !prop || prop.status !== 'pending') return;

		const now = new Date().toISOString();
		prop.status = 'rejected';
		prop.decidedAt = now;

		this.auditLog = [
			{
				id: makeId('aud'),
				timestamp: now,
				tool: prop.tool,
				command: prop.command,
				summary: prop.summary,
				decision: 'rejected' as const,
				mode: msg.source ?? 'local-offline'
			},
			...this.auditLog
		].slice(0, MAX_AUDIT_ENTRIES);
		this.saveAuditLog();

		ui.toast({ title: `Rejected: ${prop.title}` });
	}

	/** Send a chat message using active provider mode, falling back cleanly to local offline assistant. */
	async sendMessage(rawPrompt: string) {
		const prompt = rawPrompt.trim();
		if (!prompt || this.busy) return;

		const userMsg: AiChatMessage = {
			id: makeId('msg'),
			role: 'user',
			content: prompt,
			createdAt: new Date().toISOString()
		};
		this.messages = [...this.messages, userMsg];
		this.busy = true;

		try {
			const scoped = buildScopedFarmContext();
			const proposal = detectWriteProposal(prompt);
			const proposals = proposal ? [proposal] : undefined;

			const aiCfg = settings.value.ai;
			let content = '';
			let source: AiChatMessage['source'] = 'local-offline';

			if (aiCfg.mode === 'bdgo') {
				const base = aiCfg.bdgo.baseUrl.trim().replace(/\/+$/, '');
				if (base && base !== PLACEHOLDER_BDGO_URL) {
					try {
						content = await this.callBdgo(base, scoped.contextText);
						source = 'bdgo';
					} catch {
						content = buildLocalOfflineReply(
							prompt,
							scoped,
							proposal,
							'bdgo-ai-service unreachable'
						);
					}
				} else {
					content = buildLocalOfflineReply(prompt, scoped, proposal);
				}
			} else {
				const provider = aiCfg.custom.provider;
				const preset = CUSTOM_PROVIDER_PRESETS[provider];
				const apiKey = aiSecrets.getKey(provider);
				const base = aiCfg.custom.baseUrl.trim().replace(/\/+$/, '');

				if (base && (!preset.requiresKey || apiKey)) {
					try {
						content = await this.callCustomProvider(base, apiKey, scoped.contextText);
						source = 'custom';
					} catch {
						content = buildLocalOfflineReply(
							prompt,
							scoped,
							proposal,
							`${preset.label} unreachable or CORS-blocked`
						);
					}
				} else {
					content = buildLocalOfflineReply(
						prompt,
						scoped,
						proposal,
						preset.requiresKey && !apiKey ? `No ${preset.label} API key set` : undefined
					);
				}
			}

			const assistantMsg: AiChatMessage = {
				id: makeId('msg'),
				role: 'assistant',
				content,
				createdAt: new Date().toISOString(),
				source,
				toolTraces: scoped.traces,
				proposals
			};
			this.messages = [...this.messages, assistantMsg];
		} finally {
			this.busy = false;
		}
	}

	private async callBdgo(baseUrl: string, contextText: string): Promise<string> {
		const bdgo = settings.value.ai.bdgo;
		const headers: Record<string, string> = {
			'Content-Type': 'application/json',
			'X-App-Id': 'gardenos'
		};
		if (bdgo.workspaceId?.trim()) {
			headers['X-Workspace-Id'] = bdgo.workspaceId.trim();
		}

		// Standard rule: NEVER include role: 'system' in bdgo messages array.
		const chatMessages = this.messages
			.slice(-8)
			.map((m) => ({ role: m.role, content: m.content }));

		const res = await fetch(`${baseUrl}/v1/ai/chat`, {
			method: 'POST',
			headers,
			body: JSON.stringify({
				tier: bdgo.tier,
				model: bdgo.modelOverride || undefined,
				zeroRetention: bdgo.zeroRetention,
				context: contextText.slice(0, 8000),
				messages: chatMessages
			})
		});

		if (!res.ok) throw new Error(`HTTP ${res.status}`);
		const data = await res.json();
		return (
			data?.reply ??
			data?.content ??
			data?.choices?.[0]?.message?.content ??
			'Received response from GardenOS AI.'
		);
	}

	private async callCustomProvider(
		baseUrl: string,
		apiKey: string,
		contextText: string
	): Promise<string> {
		const custom = settings.value.ai.custom;
		const systemPrompt =
			'You are GardenOS AI, a concise, practical farm & garden assistant. Never fabricate farm data outside the provided context. All farm mutations require explicit user confirmation.\n\n' +
			contextText;

		const history = this.messages.slice(-8).map((m) => ({ role: m.role, content: m.content }));

		if (custom.provider === 'anthropic') {
			const res = await fetch(`${baseUrl}/messages`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					'x-api-key': apiKey,
					'anthropic-version': '2023-06-01',
					'anthropic-dangerous-direct-browser-access': 'true'
				},
				body: JSON.stringify({
					model: custom.model || 'claude-sonnet-4-20250514',
					max_tokens: custom.maxOutputTokens || 2048,
					temperature: custom.temperature ?? 0.3,
					system: systemPrompt,
					messages: history
				})
			});
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const data = await res.json();
			return data?.content?.[0]?.text ?? 'Received response from Claude.';
		}

		const headers: Record<string, string> = { 'Content-Type': 'application/json' };
		if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;

		const res = await fetch(`${baseUrl}/chat/completions`, {
			method: 'POST',
			headers,
			body: JSON.stringify({
				model: custom.model,
				temperature: custom.temperature ?? 0.3,
				max_tokens: custom.maxOutputTokens || 2048,
				messages: [{ role: 'system', content: systemPrompt }, ...history]
			})
		});
		if (!res.ok) throw new Error(`HTTP ${res.status}`);
		const data = await res.json();
		return data?.choices?.[0]?.message?.content ?? 'Received response from custom provider.';
	}

	/** Minimal connection check for /settings/ai Test Connection button. */
	async testConnection(): Promise<ConnectionTestResult> {
		const aiCfg = settings.value.ai;
		const started = performance.now();

		if (aiCfg.mode === 'bdgo') {
			const base = aiCfg.bdgo.baseUrl.trim().replace(/\/+$/, '');
			if (!base || base === PLACEHOLDER_BDGO_URL) {
				return {
					ok: true,
					status: 'placeholder_url',
					message:
						'Using default demo URL — offline local assistant is ready now. Enter your live bdgo-ai-service URL to test cloud streaming.'
				};
			}
			try {
				const res = await fetch(`${base}/v1/ai/models`, {
					method: 'GET',
					headers: { 'X-App-Id': 'gardenos' }
				});
				const latencyMs = Math.round(performance.now() - started);
				if (res.ok) {
					return {
						ok: true,
						status: 'connected',
						message: `Connected to bdgo-ai-service (${latencyMs} ms)`,
						latencyMs
					};
				}
				return {
					ok: false,
					status: res.status === 401 || res.status === 403 ? 'invalid_key' : 'unreachable',
					message: `Server responded with HTTP ${res.status}`,
					latencyMs
				};
			} catch {
				return {
					ok: false,
					status: 'unreachable',
					message: 'Could not reach bdgo-ai-service (offline or CORS blocked).'
				};
			}
		}

		// Custom BYOK mode
		const provider = aiCfg.custom.provider;
		const preset = CUSTOM_PROVIDER_PRESETS[provider];
		const apiKey = aiSecrets.getKey(provider);
		const base = aiCfg.custom.baseUrl.trim().replace(/\/+$/, '');

		if (preset.requiresKey && !apiKey) {
			return {
				ok: false,
				status: 'missing_key',
				message: `Enter your ${preset.label} API key first (stored locally on this device only).`
			};
		}
		if (!base) {
			return {
				ok: false,
				status: 'unreachable',
				message: 'Enter a Base URL for your custom provider.'
			};
		}

		try {
			let res: Response;
			if (provider === 'anthropic') {
				res = await fetch(`${base}/messages`, {
					method: 'POST',
					headers: {
						'Content-Type': 'application/json',
						'x-api-key': apiKey,
						'anthropic-version': '2023-06-01',
						'anthropic-dangerous-direct-browser-access': 'true'
					},
					body: JSON.stringify({
						model: aiCfg.custom.model || preset.defaultModel,
						max_tokens: 1,
						messages: [{ role: 'user', content: 'ping' }]
					})
				});
			} else {
				const headers: Record<string, string> = {};
				if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;
				res = await fetch(`${base}/models`, { method: 'GET', headers });
			}

			const latencyMs = Math.round(performance.now() - started);
			if (res.ok) {
				return {
					ok: true,
					status: 'connected',
					message: `Connected to ${preset.label} (${latencyMs} ms)`,
					latencyMs
				};
			}
			if (res.status === 401 || res.status === 403) {
				return {
					ok: false,
					status: 'invalid_key',
					message: `Invalid API key for ${preset.label} (HTTP ${res.status}).`,
					latencyMs
				};
			}
			return {
				ok: false,
				status: 'unreachable',
				message: `${preset.label} returned HTTP ${res.status}.`,
				latencyMs
			};
		} catch {
			return {
				ok: false,
				status: 'cors_blocked',
				message:
					provider === 'ollama'
						? 'CORS blocked or Ollama not running. Start Ollama with OLLAMA_ORIGINS=*.'
						: 'Request blocked by browser CORS or network unreachable. Try Option 1 (bdgo-ai-service) or a CORS-enabled endpoint.'
			};
		}
	}
}

export const aiAssistant = new AiAssistantStore();
