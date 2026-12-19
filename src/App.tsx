import { useEffect, useState, Suspense, lazy } from 'react'
import {
  AppShell,
  Badge,
  Button,
  Container,
  Group,
  Modal,
  Stack,
  Tabs,
  Text,
  Title,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import {
  FlaskConical,
  Gavel,
  Scale,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react'
import { AmbientBackdrop } from './components/AmbientBackdrop'
import { TokenPayModal } from './components/TokenPayModal'
import { Dashboard } from './features/market/Dashboard'
import { handleOAuthCallback, isMockMode } from './lib/tokendance'
import { soundFx } from './lib/soundFx'
import { useTokenWallet } from './lib/useTokenWallet'

const PaperLibrary = lazy(() =>
  import('./features/papers/PaperLibrary').then((m) => ({ default: m.PaperLibrary })),
)
const TopicDebate = lazy(() =>
  import('./features/market/TopicDebate').then((m) => ({ default: m.TopicDebate })),
)

export function App() {
  const [view, setView] = useState<'warroom' | 'lab'>('warroom')
  const [labTab, setLabTab] = useState<'topic' | 'papers'>('topic')
  const [brandOpen, setBrandOpen] = useState(false)
  const [walletOpen, setWalletOpen] = useState(false)
  const [demoNonce, setDemoNonce] = useState(0)
  const [sfxOn, setSfxOn] = useState(() => soundFx.isEnabled())
  const connected = useTokenWallet()

  useEffect(() => soundFx.subscribe(() => setSfxOn(soundFx.isEnabled())), [])

  // 启动时自动接收 TokenDance S256 PKCE OAuth 回调 (?code=...) 并安全存入运行内存
  useEffect(() => {
    void handleOAuthCallback().then((res) => {
      if (res.handled) {
        notifications.show({
          color: res.ok ? 'teal' : 'red',
          title: res.ok ? 'TokenPay 钱包连接成功' : 'TokenPay 授权未完成',
          message: res.message || '',
        })
      }
    })
  }, [])

  const openWalletModal = () => {
    soundFx.playTick()
    setWalletOpen(true)
  }

  const runDemo = () => {
    soundFx.playGavelStrike()
    setView('warroom')
    setDemoNonce((n) => n + 1)
  }

  return (
    <>
      <AmbientBackdrop />
      <a className="app-skip-link" href="#main-content">
        跳到主内容
      </a>
      <AppShell header={{ height: 66 }} padding="md">
        <AppShell.Header className="ic-header">
          <Group h="100%" px="md" justify="space-between" wrap="nowrap" gap="sm">
            <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
              <img
                src="./assets/bianlun-logo.png"
                alt="辩论 Agent · 黄联辩论徽章"
                className="ic-brand-logo"
                onClick={() => setBrandOpen(true)}
                title="查看品牌徽章与黄联设计档案"
              />
              <div style={{ minWidth: 0 }}>
                <Group gap={6} wrap="nowrap">
                  <Text fw={900} size="md" style={{ letterSpacing: '0.04em' }} truncate>
                    辩论 Agent
                  </Text>
                  <Badge color="gold" variant="outline" size="xs" visibleFrom="sm">
                    BIANLUN IC
                  </Badge>
                  {isMockMode() && (
                    <Badge color="yellow" variant="light" size="xs">
                      SIM
                    </Badge>
                  )}
                </Group>
                <div className="ic-brand-sub">HUANGLIAN DEBATE × INVESTMENT COMMITTEE</div>
              </div>
            </Group>

            <Group gap="xs" wrap="nowrap">
              <Button
                size="xs"
                variant={view === 'warroom' ? 'filled' : 'subtle'}
                color="gold"
                c={view === 'warroom' ? 'dark.9' : 'gray.3'}
                leftSection={<Scale size={14} />}
                onClick={() => setView('warroom')}
              >
                投委作战室
              </Button>
              <Button
                size="xs"
                variant={view === 'lab' ? 'light' : 'subtle'}
                color="gray"
                leftSection={<FlaskConical size={14} />}
                onClick={() => setView('lab')}
                visibleFrom="xs"
              >
                实验室附录
              </Button>
              <Button
                size="xs"
                variant="outline"
                color="gold"
                visibleFrom="md"
                onClick={() => {
                  soundFx.playTick()
                  setBrandOpen(true)
                }}
              >
                品牌视觉
              </Button>
              <Button
                size="xs"
                variant={sfxOn ? 'light' : 'subtle'}
                color={sfxOn ? 'gold' : 'gray'}
                onClick={() => soundFx.toggle()}
                title={sfxOn ? '点击关闭辩论厅声效' : '点击开启辩论厅声效'}
                px={8}
              >
                {sfxOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
              </Button>
              {connected ? (
                <Button
                  size="xs"
                  variant="light"
                  color="teal"
                  leftSection={<ShieldCheck size={14} />}
                  onClick={openWalletModal}
                >
                  TokenPay 在线
                </Button>
              ) : (
                <Button
                  size="xs"
                  variant="light"
                  color="gold"
                  leftSection={<Wallet size={14} />}
                  onClick={openWalletModal}
                >
                  TokenPay
                </Button>
              )}
            </Group>
          </Group>
        </AppShell.Header>

        <AppShell.Main id="main-content" tabIndex={-1}>
          <Container size="xl" py="md">
            {view === 'warroom' ? (
              <Stack gap="lg">
                {/* 华尔街终端 × 青岛黄联辩论作战室 Hero */}
                <section
                  className="warroom-hero ic-reticle"
                  aria-labelledby="hero-title"
                  style={{
                    backgroundImage:
                      "linear-gradient(102deg, rgba(5, 8, 16, 0.96) 0%, rgba(7, 11, 22, 0.86) 54%, rgba(7, 11, 22, 0.35) 100%), url('./assets/bianlun-hero.png')",
                  }}
                >
                  <Group justify="space-between" align="flex-end" wrap="wrap" gap="lg">
                    <div style={{ maxWidth: 740, minWidth: 0 }}>
                      <div className="hero-kicker">
                        <Scale size={13} />
                        <span>PRIVATE 5-SECOND INVESTMENT COMMITTEE · 省 ~58% TOKEN</span>
                      </div>
                      <Title
                        id="hero-title"
                        order={1}
                        style={{
                          fontSize: 'clamp(1.45rem, 2.7vw, 2.15rem)',
                          lineHeight: 1.24,
                          letterSpacing: '-0.01em',
                          color: '#fff',
                        }}
                      >
                        你的 5 秒私人投委会：问任何股票指数或传持仓，让多空当庭交锋
                      </Title>
                      <Text size="sm" c="gray.3" mt="xs" style={{ lineHeight: 1.65 }}>
                        灵感源自青岛胶东「黄联」辩论赛制——<strong style={{ color: '#fce2a6' }}>0-Token 纯代码先做时序形态回测与凯利仓位红线预检</strong>，再由多头进攻手与空头拆台手并行亮底牌、1 轮直撞核心分歧、首席风控官握一票否决权踩刹车，最终落槌输出「明日开盘可直接照做的行动卡」。
                      </Text>
                      <Group gap="xs" mt="sm" wrap="wrap">
                        <Badge color="gold" variant="light" size="sm" leftSection={<Sparkles size={12} />}>
                          12 步压至 5 步高密度 · 零车轱辘话
                        </Badge>
                        <Badge color="red" variant="light" size="sm">
                          超配 / 击穿止损强制红章否决
                        </Badge>
                        <Badge color="teal" variant="light" size="sm">
                          T+5 / T+20 历史同形态时序推演
                        </Badge>
                      </Group>
                    </div>

                    <Group gap="md" align="center" wrap="nowrap">
                      <img
                        src="./assets/bianlun-logo.png"
                        alt="辩论 Agent 徽章"
                        className="hero-crest-thumb"
                        onClick={() => setBrandOpen(true)}
                      />
                      <Stack gap={6}>
                        <Button
                          size="md"
                          className="btn-gavel-orbit"
                          fw={800}
                          leftSection={<Gavel size={16} />}
                          onClick={runDemo}
                        >
                          一键开庭演练
                        </Button>
                        <Text size="11px" c="dimmed" ta="center" className="mono-num">
                          5 CALLS · ~6 SEC
                        </Text>
                      </Stack>
                    </Group>
                  </Group>
                </section>

                <Dashboard demoNonce={demoNonce} />
              </Stack>
            ) : (
              <Stack gap="lg">
                <Group justify="space-between" align="center" wrap="wrap">
                  <div>
                    <Badge color="gray" variant="light" size="sm">APPENDIX // 实验室附录</Badge>
                    <Title order={2} mt={4}>专题机制辩论与可复现性实验档案馆</Title>
                    <Text size="sm" c="dimmed">
                      保留议题辩论（社保/长钱入市）与多轮复现性实验室作为扩展研究，不干扰主线「私人持仓投委会」。
                    </Text>
                  </div>
                  <Button size="xs" variant="light" color="gold" onClick={() => setView('warroom')}>
                    ← 返回私人投委作战室
                  </Button>
                </Group>

                <Tabs value={labTab} onChange={(v) => setLabTab((v as 'topic' | 'papers') || 'topic')}>
                  <Tabs.List mb="md">
                    <Tabs.Tab value="topic">专题辩论（社保/长钱入市）</Tabs.Tab>
                    <Tabs.Tab value="papers">复现实验与研究档案</Tabs.Tab>
                  </Tabs.List>
                </Tabs>

                {labTab === 'topic' ? (
                  <Suspense fallback={<Text c="dimmed">专题辩论加载中…</Text>}>
                    <TopicDebate />
                  </Suspense>
                ) : (
                  <Suspense fallback={<Text c="dimmed">研究档案加载中…</Text>}>
                    <PaperLibrary />
                  </Suspense>
                )}
              </Stack>
            )}

            <Text size="xs" c="dimmed" ta="center" mt="xl" pb="md" className="mono-num">
              BIANLUN IC · 量化回测与多智能体辩论仅作决策推演参考，不构成任何投资建议 · 严守止损与仓位纪律
            </Text>
          </Container>
        </AppShell.Main>
      </AppShell>

      <TokenPayModal opened={walletOpen} onClose={() => setWalletOpen(false)} />

      {/* 品牌视觉与黄联辩论徽章档案弹窗 */}
      <Modal
        opened={brandOpen}
        onClose={() => setBrandOpen(false)}
        title="辩论 Agent · 品牌徽章与黄联设计语言"
        size="lg"
        centered
      >
        <Stack gap="md">
          <Text size="sm" c="dimmed" style={{ lineHeight: 1.65 }}>
            徽章由发起人曾征战<strong style={{ color: '#fce2a6' }}>青岛胶东「黄联（黄海辩论联盟）」</strong>的辩论基因提炼而成：顶部法槌与立柱化作对称天平支点（正反交锋 / 多空博弈），两侧锐利双翼折射自由辩论质询锋芒，底部一抹拉丝香槟金浪弧致敬黄海之滨。
          </Text>
          <Group grow align="stretch" gap="md">
            <Stack gap={6}>
              <img
                src="./assets/bianlun-logo.png"
                alt="黄联辩论徽章 1:1 Logo"
                style={{ width: '100%', borderRadius: 8, border: '1px solid rgba(230,184,92,0.45)' }}
              />
              <Group justify="space-between">
                <Text size="xs" c="dimmed" className="mono-num">1:1 徽章主 Logo</Text>
                <a
                  href="./assets/bianlun-logo.png"
                  download="bianlun-agent-logo.png"
                  style={{ color: '#fce2a6', fontSize: 12, textDecoration: 'none' }}
                >
                  下载原图 ↓
                </a>
              </Group>
            </Stack>
            <Stack gap={6}>
              <img
                src="./assets/bianlun-hero.png"
                alt="16:9 投委作战室封面"
                style={{ width: '100%', borderRadius: 8, border: '1px solid rgba(230,184,92,0.45)' }}
              />
              <Group justify="space-between">
                <Text size="xs" c="dimmed" className="mono-num">16:9 Gallery / 作战室封面</Text>
                <a
                  href="./assets/bianlun-hero.png"
                  download="bianlun-agent-cover-16x9.png"
                  style={{ color: '#fce2a6', fontSize: 12, textDecoration: 'none' }}
                >
                  下载原图 ↓
                </a>
              </Group>
            </Stack>
          </Group>
        </Stack>
      </Modal>
    </>
  )
}
