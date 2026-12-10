<script lang="ts">
	import { goto } from '$app/navigation';
	import AppLogo from '$lib/components/app/AppLogo.svelte';
	import QuickSettings from '$lib/components/app/QuickSettings.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { settings, type ScaleTierPreset } from '$lib/stores/settings.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { loadSampleFarm, markWelcomeSeen } from '$lib/utils/sample-farm';

	const isLo = $derived(settings.value.locale.lang === 'lo');

	const copy = $derived(
		isLo
			? {
					badge: 'ລະບົບຈັດການສວນ ແລະ ຟາມແບບ Offline-First',
					heroTitle: 'ລະບົບຈັດການສວນ ແລະ ຟາມຄົບວົງຈອນ — ບໍ່ມີອິນເຕີເນັດກໍ່ໃຊ້ງານໄດ້',
					heroSub:
						'ວາງແຜນການປູກ, ຕິດຕາມຜົນຜະລິດ, ຄາດຄະເນກຳໄລ, ຂາຍໜ້າຮ້ານ POS, ອອກ QR ກວດສອບແຫຼ່ງທີ່ມາ ແລະ ຜູ້ຊ່ວຍ AI ທີ່ປົກປ້ອງຄວາມເປັນສ່ວນຕົວ.',
					startLocal: 'ເລີ່ມໃຊ້ຟຣີທັນທີ (ບໍ່ຕ້ອງສະໝັກ)',
					trySample: 'ທົດລອງຂໍ້ມູນຟາມຕົວຢ່າງ',
					signIn: 'ເຂົ້າສູ່ລະບົບ Nostr',
					openApp: 'ເຂົ້າໜ້າຫຼັກ',
					installApp: 'ຕິດຕັ້ງແອັບ',
					scaleTitle: 'ເລືອກຂະໜາດສວນ ຫຼື ຟາມຂອງທ່ານ',
					scaleSub: 'ເລືອກແລ້ວລະບົບຈະເປີດຟີເຈີທີ່ເໝາະສົມໃຫ້ອັດຕະໂນມັດ (ປ່ຽນໄດ້ພາຍຫຼັງ)',
					featuresTitle: 'ຄົບທຸກເຄື່ອງມືສຳລັບຊາວກະສິກອນຍຸກໃໝ່',
					stepsTitle: 'ເລີ່ມຕົ້ນໃຊ້ງານພາຍໃນ 30 ວິນາທີ',
					trust1: 'ໃຊ້ງານ Offline 100%',
					trust2: 'ຂໍ້ມູນເປັນຂອງທ່ານ (Nostr)',
					trust3: 'AI Zero-Retention',
					trust4: 'Web · iOS · Android · Desktop',
					ctaTitle: 'ພ້ອມຈັດການສວນຂອງທ່ານແບບມືອາຊີບແລ້ວບໍ່?',
					ctaSub: 'ເລີ່ມຟຣີເທິງອຸປະກອນຂອງທ່ານ ຫຼື ທົດລອງຟາມຕົວຢ່າງໄດ້ເລີຍ.'
				}
			: {
					badge: 'Local-First · Offline PWA · Nostr Synced',
					heroTitle: 'Your Farm & Garden OS — Offline-Ready, AI-Assisted, Yours Forever.',
					heroSub:
						'Plan beds, simulate yields & cashflow, track irrigation and pest safety, sell with offline POS & QR passports, and chat with a privacy-first AI Copilot.',
					startLocal: 'Start Free Locally',
					trySample: 'Try Sample Farm',
					signIn: 'Sign in with Nostr',
					openApp: 'Open App',
					installApp: 'Install App',
					scaleTitle: 'Choose Your Scale — Grows With You',
					scaleSub:
						'Click your farm size to activate the right modules immediately (you can customize anytime).',
					featuresTitle: 'Everything Modern Growers Need in One Workspace',
					stepsTitle: 'Up and Running in 30 Seconds',
					trust1: '100% Offline Field Ready',
					trust2: 'Own Your Data via Nostr',
					trust3: 'Zero-Retention AI & BYOK',
					trust4: 'Web · iOS · macOS · Android · Desktop',
					ctaTitle: 'Ready to run your garden or farm like a pro?',
					ctaSub: 'Start locally with zero sign-up wall, or explore a pre-filled sample farm in 1 click.'
				}
	);

	const scales: {
		id: ScaleTierPreset;
		icon: string;
		title: string;
		titleLo: string;
		desc: string;
		descLo: string;
		tags: string[];
	}[] = [
		{
			id: 'garden',
			icon: 'sprout',
			title: 'Home Garden',
			titleLo: 'ສວນຄົວເຮືອນ',
			desc: 'Beds, crops, harvests, watering, pests & farm simulator.',
			descLo: 'ແປງປູກ, ພືດ, ການເກັບກ່ຽວ, ຫົດນ້ຳ, ສັດຕູພືດ ແລະ ຈຳລອງຟາມ.',
			tags: ['2D Beds', 'Weather', 'AI Plan']
		},
		{
			id: 'smallholder',
			icon: 'tractor',
			title: 'Smallholder Farm',
			titleLo: 'ຟາມຂະໜາດນ້ອຍ-ກາງ',
			desc: 'Adds tasks, inventory, orchards, livestock, finance & POS.',
			descLo: 'ເພີ່ມວຽກງານ, ສາງວັດສະດຸ, ສວນໄມ້ກິນໝາກ, ລ້ຽງສັດ, ການເງິນ ແລະ ຂາຍໜ້າຮ້ານ.',
			tags: ['POS', 'Finance', 'Livestock']
		},
		{
			id: 'commercial',
			icon: 'store',
			title: 'Commercial Farm',
			titleLo: 'ຟາມການຄ້າ',
			desc: 'Adds packhouse QR passports, CRM, CSA boxes, crew & IoT.',
			descLo: 'ເພີ່ມໂຮງຄັດແຍກ QR, ລູກຄ້າ CRM, ກ່ອງ CSA, ທີມງານ ແລະ IoT.',
			tags: ['QR Trace', 'CSA', 'Crew']
		},
		{
			id: 'enterprise',
			icon: 'building-2',
			title: 'Co-op & Enterprise',
			titleLo: 'ສະຫະກອນ & ອົງກອນ',
			desc: 'Full suite with GAP compliance vault & outgrower hub.',
			descLo: 'ຄົບທຸກລະບົບ ພ້ອມເອກະສານ GAP ແລະ ສູນຮັບຊື້ສະມາຊິກ.',
			tags: ['GAP Vault', 'Outgrower', 'Multi-Site']
		}
	];

	const features: {
		icon: string;
		title: string;
		titleLo: string;
		desc: string;
		descLo: string;
	}[] = [
		{
			icon: 'layout-grid',
			title: '2D Bed Planner & Yield Simulator',
			titleLo: 'ວາງແຜນແປງ 2D ແລະ ຈຳລອງຜົນຜະລິດ',
			desc: 'Map plots, companion crops, succession timelines, and forecast seasonal revenue before planting.',
			descLo: 'ຈັດວາງແປງປູກ, ພືດຄູ່ກັນ ແລະ ຄາດຄະເນລາຍຮັບ-ລາຍຈ່າຍກ່ອນລົງມືປູກ.'
		},
		{
			icon: 'droplets',
			title: 'Smart Agronomy, Weather & PHI Safety',
			titleLo: 'ພະຍາກອນອາກາດ, ຊົນລະປະທານ ແລະ ຄວາມປອດໄພ',
			desc: 'Live Open-Meteo forecasts, irrigation schedules, soil tests, and automatic pre-harvest interval guards.',
			descLo: 'ພະຍາກອນອາກາດສົດ, ຕາຕະລາງຫົດນ້ຳ, ກວດດິນ ແລະ ແຈ້ງເຕືອນໄລຍະປອດໄພກ່ອນເກັບກ່ຽວ.'
		},
		{
			icon: 'qr-code',
			title: 'Offline POS & Farm-to-Fork QR Passports',
			titleLo: 'ຂາຍໜ້າຮ້ານ Offline ແລະ QR ກວດສອບແຫຼ່ງທີ່ມາ',
			desc: 'Catch-weight farmstand checkout, LaoQR/cash receipts, packhouse lot labels, and 24h FSMA/GAP trace exports.',
			descLo: 'ຂາຍໜ້າສວນແບບຊັ່ງນ້ຳໜັກ, ອອກ QR ປະຈຳລັອດເກັບກ່ຽວ ແລະ ກວດສອບຍ້ອນຫຼັງໄດ້ທັນທີ.'
		},
		{
			icon: 'sparkles',
			title: 'Privacy-First AI Copilot',
			titleLo: 'ຜູ້ຊ່ວຍ AI ທີ່ປົກປ້ອງຄວາມເປັນສ່ວນຕົວ',
			desc: 'Ask by text, photo, or voice. Every farm mutation uses approval cards — with Zero Retention or your own BYOK key.',
			descLo: 'ຖາມດ້ວຍຂໍ້ຄວາມ, ຮູບພາບ ຫຼື ສຽງ. ທຸກການບັນທຶກຕ້ອງຜ່ານການຢືນຢັນຈາກທ່ານກ່ອນສະເໝີ.'
		},
		{
			icon: 'wifi-off',
			title: '100% Offline Field Ready',
			titleLo: 'ໃຊ້ງານໄດ້ແມ້ບໍ່ມີສັນຍານເນັດ',
			desc: 'Log harvests, tasks, and sales deep in the field with instant local storage and automatic sync later.',
			descLo: 'ບັນທຶກຂໍ້ມູນກາງໄຮ່ກາງສວນໄດ້ທັນທີ ແລ້ວຊິ້ງອັດຕະໂນມັດເມື່ອມີອິນເຕີເນັດ.'
		},
		{
			icon: 'key-round',
			title: 'Self-Sovereign Nostr Sync',
			titleLo: 'ເປັນເຈົ້າຂອງຂໍ້ມູນດ້ວຍ Nostr',
			desc: 'No vendor lock-in. Sign in with NIP-07, NIP-46 bunker, or nsec to sync across Web, iOS, macOS, Android & Desktop.',
			descLo: 'ບໍ່ຜູກມັດກັບເຊີເວີໃດໜຶ່ງ ຊິ້ງຂໍ້ມູນລະຫວ່າງມືຖື ແລະ ຄອມພິວເຕີດ້ວຍກະແຈ Nostr ຂອງທ່ານ.'
		}
	];

	function enterApp(preset?: ScaleTierPreset) {
		if (preset) settings.applyFeaturePreset(preset);
		markWelcomeSeen();
		goto('/');
	}

	function handleTrySample() {
		loadSampleFarm();
		ui.success(
			isLo ? 'ໂຫຼດຂໍ້ມູນຟາມຕົວຢ່າງສຳເລັດ!' : 'Sample farm loaded!',
			isLo
				? 'ພ້ອມທົດລອງ Dashboard, ກຣາຟ ແລະ AI Copilot ແລ້ວ.'
				: 'Explore the live Dashboard, charts, harvests, and AI Copilot.'
		);
		goto('/');
	}
</script>

<svelte:head>
	<title>GardenOS — Local-First Farm &amp; Garden OS</title>
</svelte:head>

<div class="min-h-dvh w-full">
	<!-- Top Floating Header -->
	<header class="sticky top-0 z-20 mx-auto flex w-full max-w-[1200px] items-center justify-between gap-3 px-4 py-4 sm:px-6">
		<a href="/welcome" class="flex items-center gap-2">
			<AppLogo size={34} />
		</a>

		<div class="flex items-center gap-2">
			<!-- Quick EN / LO toggle -->
			<div class="bento-card flex h-9 items-center rounded-full p-0.5 text-[11px] font-semibold">
				<button
					type="button"
					onclick={() => settings.setLocale({ lang: 'en' })}
					class="rounded-full px-2.5 py-1 transition {!isLo
						? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
						: 'text-muted hover:text-fg'}"
				>
					EN
				</button>
				<button
					type="button"
					onclick={() => settings.setLocale({ lang: 'lo' })}
					class="rounded-full px-2.5 py-1 transition {isLo
						? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
						: 'text-muted hover:text-fg'}"
				>
					ລາວ
				</button>
			</div>

			<div class="bento-card flex h-9 w-9 items-center justify-center rounded-full">
				<QuickSettings />
			</div>

			{#if ui.canInstall}
				<button
					type="button"
					onclick={() => void ui.triggerInstall()}
					class="btn-ghost hidden h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold sm:inline-flex"
				>
					<Icon name="download" size={13} />
					{copy.installApp}
				</button>
			{/if}

			<button
				type="button"
				onclick={() => enterApp()}
				class="btn-accent inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold"
			>
				{copy.openApp}
				<Icon name="arrow-right" size={13} />
			</button>
		</div>
	</header>

	<main class="mx-auto w-full max-w-[1200px] space-y-14 px-4 pt-4 pb-20 sm:px-6">
		<!-- 1. Hero Section -->
		<section class="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
			<div class="space-y-5 lg:col-span-7">
				<span
					class="inline-flex items-center gap-2 rounded-full border border-[var(--accent)]/30 bg-[var(--accent-dim)] px-3 py-1 text-xs font-semibold text-[var(--accent)]"
				>
					<Icon name="sprout" size={13} />
					{copy.badge}
				</span>

				<h1 class="display-font text-3xl leading-tight font-bold tracking-tight text-[var(--fg)] sm:text-5xl">
					{copy.heroTitle}
				</h1>

				<p class="text-muted max-w-xl text-sm leading-relaxed sm:text-base">
					{copy.heroSub}
				</p>

				<div class="flex flex-wrap items-center gap-3 pt-1">
					<button
						type="button"
						onclick={() => enterApp()}
						class="btn-accent inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold shadow-sm"
					>
						<Icon name="play" size={15} />
						{copy.startLocal}
					</button>

					<button
						type="button"
						onclick={handleTrySample}
						class="btn-ghost inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold"
					>
						<Icon name="sparkles" size={15} class="text-accent" />
						{copy.trySample}
					</button>

					<a
						href="/login"
						onclick={() => markWelcomeSeen()}
						class="text-muted hover:text-fg inline-flex items-center gap-1.5 px-2 py-2 text-xs font-semibold transition"
					>
						<Icon name="key-round" size={14} />
						{copy.signIn}
					</a>
				</div>
			</div>

			<!-- Interactive Mini Bento Preview -->
			<div class="lg:col-span-5">
				<div class="bento-card space-y-3 p-5">
					<div class="flex items-center justify-between gap-2">
						<div class="flex items-center gap-2">
							<span class="h-2.5 w-2.5 rounded-full bg-emerald-400"></span>
							<span class="text-xs font-semibold text-[var(--fg)]">Mekong Organic Garden</span>
						</div>
						<span class="rounded-full bg-[var(--surface-2)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--muted)]">
							26°C · 72% RH
						</span>
					</div>

					<div class="grid grid-cols-2 gap-3">
						<div class="bento-hero-accent p-4">
							<div class="text-[11px] opacity-85">Harvest This Season</div>
							<div class="mt-1 text-2xl font-bold">80.5 kg</div>
							<div class="mt-1 text-[10px] opacity-85">Grade A · +18% vs plan</div>
						</div>
						<div class="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-4">
							<div class="text-muted text-[11px]">Net Profit</div>
							<div class="mt-1 text-2xl font-bold text-[var(--fg)]">$390</div>
							<div class="mt-1 text-[10px] font-semibold text-emerald-500">+$485 income</div>
						</div>
					</div>

					<div class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
						<div class="flex items-center gap-2 text-xs font-semibold text-[var(--fg)]">
							<Icon name="sparkles" size={13} class="text-accent" />
							GardenOS AI Copilot
						</div>
						<p class="text-muted mt-1 text-[11px] leading-relaxed">
							“Thai Sweet Basil in Raised Beds is ready for harvest. Want me to create a morning harvest task?”
						</p>
						<div class="mt-2 flex items-center gap-2">
							<span class="rounded-full bg-[var(--accent)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--accent-contrast)]">
								✓ Approve &amp; Save
							</span>
							<span class="rounded-full border border-[var(--border)] px-2.5 py-0.5 text-[10px] text-[var(--muted)]">
								Zero-Retention
							</span>
						</div>
					</div>
				</div>
			</div>
		</section>

		<!-- 2. Interactive Choose Your Scale -->
		<section class="space-y-4">
			<div class="text-center">
				<h2 class="display-font text-2xl font-bold text-[var(--fg)]">{copy.scaleTitle}</h2>
				<p class="text-muted mt-1 text-sm">{copy.scaleSub}</p>
			</div>

			<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
				{#each scales as s (s.id)}
					<button
						type="button"
						onclick={() => enterApp(s.id)}
						class="bento-card group flex flex-col items-start gap-3 p-5 text-left transition hover:-translate-y-0.5 hover:border-[var(--accent)]"
					>
						<div class="icon-box flex h-10 w-10 items-center justify-center rounded-xl">
							<Icon name={s.icon} size={18} class="text-accent" />
						</div>
						<div>
							<div class="flex items-center gap-1.5 text-sm font-bold text-[var(--fg)]">
								<span>{isLo ? s.titleLo : s.title}</span>
								<Icon
									name="arrow-right"
									size={13}
									class="text-accent opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100"
								/>
							</div>
							<p class="text-muted mt-1 text-xs leading-relaxed">
								{isLo ? s.descLo : s.desc}
							</p>
						</div>
						<div class="mt-auto flex flex-wrap gap-1.5 pt-1">
							{#each s.tags as tag (tag)}
								<span
									class="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[10px] font-medium text-[var(--muted)]"
								>
									{tag}
								</span>
							{/each}
						</div>
					</button>
				{/each}
			</div>
		</section>

		<!-- 3. 6-Card Bento Feature Showcase -->
		<section class="space-y-4">
			<h2 class="display-font text-center text-2xl font-bold text-[var(--fg)]">
				{copy.featuresTitle}
			</h2>

			<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
				{#each features as f (f.title)}
					<div class="bento-card flex flex-col gap-3 p-5">
						<div class="icon-box flex h-10 w-10 items-center justify-center rounded-xl">
							<Icon name={f.icon} size={18} class="text-accent" />
						</div>
						<h3 class="text-sm font-bold text-[var(--fg)]">{isLo ? f.titleLo : f.title}</h3>
						<p class="text-muted text-xs leading-relaxed">{isLo ? f.descLo : f.desc}</p>
					</div>
				{/each}
			</div>
		</section>

		<!-- 4. 3-Step Quick Start -->
		<section class="bento-card p-6 sm:p-8">
			<h2 class="display-font mb-6 text-center text-xl font-bold text-[var(--fg)]">
				{copy.stepsTitle}
			</h2>
			<div class="grid grid-cols-1 gap-6 sm:grid-cols-3">
				<div class="flex items-start gap-3">
					<span
						class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-xs font-bold text-[var(--accent-contrast)]"
						>1</span
					>
					<div>
						<div class="text-sm font-semibold text-[var(--fg)]">
							{isLo ? 'ເລືອກຂະໜາດສວນ' : 'Pick Your Scale'}
						</div>
						<p class="text-muted mt-0.5 text-xs">
							{isLo
								? 'ເລີ່ມຈາກສວນຄົວເຮືອນ ແລະ ຂະຫຍາຍເປັນຟາມການຄ້າໄດ້ທຸກເວລາ.'
								: 'Start minimal as a Home Garden and unlock POS, Livestock & GAP anytime.'}
						</p>
					</div>
				</div>
				<div class="flex items-start gap-3">
					<span
						class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-xs font-bold text-[var(--accent-contrast)]"
						>2</span
					>
					<div>
						<div class="text-sm font-semibold text-[var(--fg)]">
							{isLo ? 'ເພີ່ມແປງປູກ ຫຼື ໃຫ້ AI ວາງແຜນ' : 'Add a Plot or Let AI Plan It'}
						</div>
						<p class="text-muted mt-0.5 text-xs">
							{isLo
								? 'ສ້າງແປງປູກເອງ ຫຼື ພິມບອກ AI ໃຫ້ຊ່ວຍອອກແບບສວນເລີ່ມຕົ້ນໃຫ້.'
								: 'Create beds manually or ask GardenOS AI to initialize your whole starter plan.'}
						</p>
					</div>
				</div>
				<div class="flex items-start gap-3">
					<span
						class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-xs font-bold text-[var(--accent-contrast)]"
						>3</span
					>
					<div>
						<div class="text-sm font-semibold text-[var(--fg)]">
							{isLo ? 'ບັນທຶກ & ຂາຍແບບ Offline' : 'Track Harvests & Sell Offline'}
						</div>
						<p class="text-muted mt-0.5 text-xs">
							{isLo
								? 'ບັນທຶກຜົນຜະລິດ, ລາຍຮັບ-ລາຍຈ່າຍ ແລະ ຊິ້ງຂ້າມອຸປະກອນຜ່ານ Nostr.'
								: 'Log harvests, run farmstand POS, and sync securely across devices via Nostr.'}
						</p>
					</div>
				</div>
			</div>
		</section>

		<!-- 5. Trust & Ownership Strip -->
		<section class="flex flex-wrap items-center justify-center gap-3 text-xs font-medium text-[var(--muted)]">
			<span class="bento-card inline-flex items-center gap-1.5 rounded-full px-3.5 py-2">
				<Icon name="wifi-off" size={13} class="text-accent" />
				{copy.trust1}
			</span>
			<span class="bento-card inline-flex items-center gap-1.5 rounded-full px-3.5 py-2">
				<Icon name="key-round" size={13} class="text-accent" />
				{copy.trust2}
			</span>
			<span class="bento-card inline-flex items-center gap-1.5 rounded-full px-3.5 py-2">
				<Icon name="shield-check" size={13} class="text-accent" />
				{copy.trust3}
			</span>
			<span class="bento-card inline-flex items-center gap-1.5 rounded-full px-3.5 py-2">
				<Icon name="smartphone" size={13} class="text-accent" />
				{copy.trust4}
			</span>
		</section>

		<!-- 6. Bottom CTA -->
		<section class="bento-hero-accent p-8 text-center">
			<h2 class="display-font text-2xl font-bold">{copy.ctaTitle}</h2>
			<p class="mx-auto mt-2 max-w-lg text-sm opacity-90">{copy.ctaSub}</p>
			<div class="mt-5 flex flex-wrap items-center justify-center gap-3">
				<button
					type="button"
					onclick={() => enterApp()}
					class="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[#111114] shadow-sm transition hover:opacity-90"
				>
					<Icon name="play" size={14} />
					{copy.startLocal}
				</button>
				<button
					type="button"
					onclick={handleTrySample}
					class="inline-flex items-center gap-2 rounded-full border border-white/40 bg-white/15 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/25"
				>
					<Icon name="sparkles" size={14} />
					{copy.trySample}
				</button>
			</div>
		</section>
	</main>
</div>
