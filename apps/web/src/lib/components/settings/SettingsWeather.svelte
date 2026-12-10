<script lang="ts">
	import { settings, type WeatherProvider } from '$lib/stores/settings.svelte';
	import { agronomy, DEFAULT_COORDS } from '$lib/stores/agronomy.svelte';
	import { garden } from '$lib/stores/garden.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { t } from '$lib/utils/i18n.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import GlassCard from '$lib/components/ui/GlassCard.svelte';
	import Toggle from '$lib/components/ui/Toggle.svelte';
	import SettingsSection from './SettingsSection.svelte';

	const providers = [
		{
			value: 'open-meteo' as const,
			icon: 'cloud-sun',
			titleKey: 'sec.weatherOpenMeteo',
			descKey: 'sec.weatherOpenMeteoDesc'
		},
		{
			value: 'custom' as const,
			icon: 'plug-zap',
			titleKey: 'sec.weatherCustom',
			descKey: 'sec.weatherCustomDesc'
		}
	];

	const refreshOptions = [5, 10, 20, 30, 60];

	let testingWeather = $state(false);
	let testingIot = $state(false);

	const iotUrlValid = $derived.by(() => {
		const value = settings.state.weather.iotUrl.trim();
		if (!value) return true;
		try {
			const url = new URL(value);
			return url.protocol === 'http:' || url.protocol === 'https:';
		} catch {
			return false;
		}
	});

	function chooseProvider(value: WeatherProvider) {
		settings.setWeather({ provider: value });
	}

	const coords = $derived({
		lat: typeof garden.state.farm.lat === 'number' ? garden.state.farm.lat : DEFAULT_COORDS.lat,
		lng: typeof garden.state.farm.lng === 'number' ? garden.state.farm.lng : DEFAULT_COORDS.lng
	});

	async function testWeather() {
		testingWeather = true;
		await agronomy.fetchWeather(coords.lat, coords.lng, true);
		testingWeather = false;
		if (agronomy.weatherError) ui.error(t('sec.weatherTestFailed'), agronomy.weatherError);
		else ui.success(t('sec.weatherTestOk'));
	}

	async function testIot() {
		testingIot = true;
		const ok = await agronomy.fetchIot(true);
		testingIot = false;
		if (ok) ui.success(t('sec.iotTestOk'));
		else ui.error(t('sec.iotTestFailed'), agronomy.iotError ?? undefined);
	}
</script>

<SettingsSection icon="cloud-sun" title={t('sec.weatherTitle')} description={t('sec.weatherDesc')}>
	<div class="space-y-5">
		<GlassCard class="space-y-5 p-4 sm:p-6">
			<div>
				<div class="text-muted mb-3 text-xs font-semibold tracking-wider uppercase">
					{t('sec.weatherProvider')}
				</div>
				<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
					{#each providers as p (p.value)}
						<button
							type="button"
							class="flex items-start gap-3 rounded-xl border p-4 text-left transition {settings
								.state.weather.provider === p.value
								? 'border-[var(--accent)] bg-[var(--accent-dim)]'
								: 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-2)]'}"
							onclick={() => chooseProvider(p.value)}
						>
							<span
								class="bg-surface-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
							>
								<Icon name={p.icon} size={16} class="text-accent" />
							</span>
							<span class="min-w-0">
								<span class="flex items-center gap-2 text-sm font-semibold">
									{t(p.titleKey)}
									{#if settings.state.weather.provider === p.value}
										<Icon name="check" size={14} class="text-accent" />
									{/if}
								</span>
								<span class="text-muted mt-0.5 block text-xs leading-relaxed">
									{t(p.descKey)}
								</span>
							</span>
						</button>
					{/each}
				</div>
				<p class="text-muted-2 mt-2 text-[11px]">{t('sec.weatherProviderHint')}</p>
			</div>

			{#if settings.state.weather.provider === 'custom'}
				<div class="space-y-4 border-t border-[var(--border)] pt-5">
					<div>
						<label class="text-muted mb-1.5 block text-xs font-semibold" for="weather-url">
							{t('sec.weatherCustomUrl')}
						</label>
						<input
							id="weather-url"
							class="input-glass w-full rounded-lg px-3 py-2.5 font-mono text-sm"
							placeholder={'https://api.example.com/weather?lat={lat}&lon={lng}&key={key}'}
							value={settings.state.weather.customUrl}
							oninput={(e) => settings.setWeather({ customUrl: e.currentTarget.value })}
						/>
						<p class="text-muted-2 mt-1.5 text-[11px]">{t('sec.weatherCustomUrlHint')}</p>
					</div>

					<div>
						<label class="text-muted mb-1.5 block text-xs font-semibold" for="weather-key">
							{t('sec.weatherApiKey')}
						</label>
						<input
							id="weather-key"
							type="password"
							class="input-glass w-full rounded-lg px-3 py-2.5 font-mono text-sm"
							placeholder="••••••••"
							autocomplete="off"
							value={settings.state.weather.apiKey}
							oninput={(e) => settings.setWeather({ apiKey: e.currentTarget.value })}
						/>
						<p class="text-muted-2 mt-1.5 text-[11px]">{t('sec.weatherApiKeyHint')}</p>
					</div>
				</div>
			{/if}

			<div
				class="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-5"
			>
				<div>
					<div class="text-sm font-medium">{t('sec.weatherTest')}</div>
					<div class="text-muted mt-0.5 text-xs">{t('sec.weatherTestDesc')}</div>
				</div>
				<button
					type="button"
					class="btn-ghost flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium"
					disabled={testingWeather}
					onclick={testWeather}
				>
					<Icon
						name={testingWeather ? 'loader-2' : 'refresh-cw'}
						size={13}
						class={testingWeather ? 'animate-spin' : ''}
					/>
					{testingWeather ? t('sec.testing') : t('sec.testConnection')}
				</button>
			</div>
		</GlassCard>

		<GlassCard class="space-y-1 p-4 sm:p-6">
			<div class="flex items-center justify-between gap-4 border-b border-[var(--border)] py-3.5">
				<div class="flex items-center gap-3">
					<div class="bg-surface-2 flex h-10 w-10 items-center justify-center rounded-xl">
						<Icon name="layout-dashboard" size={16} class="text-accent" />
					</div>
					<div>
						<div class="text-sm font-medium">{t('sec.weatherShowDashboard')}</div>
						<div class="text-muted mt-0.5 text-xs">{t('sec.weatherShowDashboardDesc')}</div>
					</div>
				</div>
				<Toggle
					checked={settings.state.weather.showOnDashboard}
					ariaLabel={t('sec.weatherShowDashboard')}
					onToggle={(v) => settings.setWeather({ showOnDashboard: v })}
				/>
			</div>

			<div class="flex items-center justify-between gap-4 py-3.5">
				<div>
					<div class="text-sm font-medium">{t('sec.weatherRefresh')}</div>
					<div class="text-muted mt-0.5 text-xs">{t('sec.weatherRefreshHint')}</div>
				</div>
				<select
					class="input-glass rounded-lg px-3 py-2 text-sm"
					value={settings.state.weather.refreshMinutes}
					onchange={(e) => settings.setWeather({ refreshMinutes: Number(e.currentTarget.value) })}
				>
					{#each refreshOptions as m (m)}
						<option value={m}>{t('sec.weatherRefreshEvery', { n: m })}</option>
					{/each}
				</select>
			</div>
		</GlassCard>

		<GlassCard class="space-y-4 p-4 sm:p-6">
			<div class="flex items-center justify-between gap-4">
				<div class="flex items-center gap-3">
					<div class="bg-surface-2 flex h-10 w-10 items-center justify-center rounded-xl">
						<Icon name="cpu" size={16} class="text-accent" />
					</div>
					<div>
						<div class="text-sm font-medium">{t('sec.iotEnable')}</div>
						<div class="text-muted mt-0.5 text-xs">{t('sec.iotEnableDesc')}</div>
					</div>
				</div>
				<Toggle
					checked={settings.state.weather.iotEnabled}
					ariaLabel={t('sec.iotEnable')}
					onToggle={(v) => settings.setWeather({ iotEnabled: v })}
				/>
			</div>

			{#if settings.state.weather.iotEnabled}
				<div class="space-y-4 border-t border-[var(--border)] pt-4">
					<div>
						<label class="text-muted mb-1.5 block text-xs font-semibold" for="iot-url">
							{t('sec.iotUrl')}
						</label>
						<input
							id="iot-url"
							class="input-glass w-full rounded-lg px-3 py-2.5 font-mono text-sm"
							placeholder="http://192.168.1.50/api/sensors"
							value={settings.state.weather.iotUrl}
							oninput={(e) => settings.setWeather({ iotUrl: e.currentTarget.value })}
						/>
						<p class="text-muted-2 mt-1.5 text-[11px]">{t('sec.iotUrlHint')}</p>
						{#if !iotUrlValid}
							<p class="text-negative mt-1.5 flex items-center gap-1.5 text-[11px]">
								<Icon name="alert-circle" size={11} />{t('sec.iotUrlInvalid')}
							</p>
						{/if}
					</div>

					<div>
						<label class="text-muted mb-1.5 block text-xs font-semibold" for="iot-token">
							{t('sec.iotToken')}
						</label>
						<input
							id="iot-token"
							type="password"
							class="input-glass w-full rounded-lg px-3 py-2.5 font-mono text-sm"
							placeholder="••••••••"
							autocomplete="off"
							value={settings.state.weather.iotToken}
							oninput={(e) => settings.setWeather({ iotToken: e.currentTarget.value })}
						/>
						<p class="text-muted-2 mt-1.5 text-[11px]">{t('sec.iotTokenHint')}</p>
					</div>

					<div class="flex flex-wrap items-center justify-between gap-3">
						<div class="text-muted-2 flex items-center gap-1.5 text-[11px]">
							<Icon name="shield-check" size={12} />
							{t('sec.weatherKeyPrivacy')}
						</div>
						<button
							type="button"
							class="btn-ghost flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium"
							disabled={testingIot || !iotUrlValid || !settings.state.weather.iotUrl.trim()}
							onclick={testIot}
						>
							<Icon
								name={testingIot ? 'loader-2' : 'plug-zap'}
								size={13}
								class={testingIot ? 'animate-spin' : ''}
							/>
							{testingIot ? t('sec.testing') : t('sec.testConnection')}
						</button>
					</div>
				</div>
			{/if}
		</GlassCard>
	</div>
</SettingsSection>
