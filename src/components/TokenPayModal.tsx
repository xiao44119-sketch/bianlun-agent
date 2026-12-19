import { useEffect, useState } from 'react'
import {
  Badge,
  Button,
  Divider,
  Group,
  Modal,
  PasswordInput,
  Select,
  Stack,
  Switch,
  Text,
  TextInput,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { ExternalLink, KeyRound, LogOut, RefreshCw, ShieldCheck, Wallet } from 'lucide-react'
import {
  getWalletSnapshot,
  logoutTokenPay,
  MODEL_OPTIONS,
  openTokenDanceUrl,
  queryTokenPayBalance,
  redeemTokenPayCode,
  setAppUrl,
  setMockModeOverride,
  setModelId,
  setSessionApiKey,
  startOAuthLogin,
  subscribeConnected,
} from '../lib/tokendance'

export interface TokenPayModalProps {
  opened: boolean
  onClose: () => void
}

export function TokenPayModal({ opened, onClose }: TokenPayModalProps) {
  const [snap, setSnap] = useState(() => getWalletSnapshot())
  const [appUrlInput, setAppUrlInput] = useState(snap.appUrl)
  const [manualKey, setManualKey] = useState('')
  const [redeemCode, setRedeemCode] = useState('')
  const [statusMsg, setStatusMsg] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const sync = () => {
      const next = getWalletSnapshot()
      setSnap(next)
      setAppUrlInput(next.appUrl)
    }
    sync()
    return subscribeConnected(sync)
  }, [opened])

  const handleOAuth = async () => {
    try {
      setAppUrl(appUrlInput)
      await startOAuthLogin()
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : String(err))
    }
  }

  const handleSaveSessionKey = () => {
    const clean = manualKey.trim()
    setAppUrl(appUrlInput)
    setSessionApiKey(clean)
    setManualKey('')
    if (clean) {
      setStatusMsg('已加载到当前页面内存（绝不写入 localStorage），已自动切至 TokenPay 实扣真机模式！')
      notifications.show({ color: 'teal', title: 'TokenPay 钱包已连接', message: '密钥仅驻留运行内存，可立即实扣开庭辩论。' })
    } else {
      setStatusMsg('已清除当前会话内存密钥。')
    }
  }

  const handleLogout = () => {
    logoutTokenPay()
    setStatusMsg('已解除当前会话 TokenPay 授权。')
    notifications.show({ color: 'gray', title: '已断开 TokenPay', message: '内存密钥已立即清空。' })
  }

  const handleCheckBalance = async () => {
    setBusy(true)
    setStatusMsg('正在查询 TokenPay 账户余额…')
    try {
      const r = await queryTokenPayBalance()
      setStatusMsg(r.text)
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const handleRedeem = async () => {
    if (!redeemCode.trim()) return
    setBusy(true)
    setStatusMsg('正在核销额度码…')
    try {
      const msg = await redeemTokenPayCode(redeemCode)
      setRedeemCode('')
      setStatusMsg(msg)
      notifications.show({ color: 'teal', title: '核销成功', message: msg })
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={
        <Group gap={8}>
          <Wallet size={17} color="#e6b85c" />
          <Text fw={800} size="sm" className="mono-num">
            TOKENPAY // 算力微支付钱包与归因中心
          </Text>
        </Group>
      }
      size="md"
      centered
    >
      <Stack gap="sm">
        {/* 当前连接态说明 */}
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 8,
            border: snap.connected ? '1px solid rgba(45,212,160,0.4)' : '1px solid rgba(230,184,92,0.38)',
            background: snap.connected ? 'rgba(45,212,160,0.08)' : 'rgba(230,184,92,0.06)',
          }}
        >
          <Group justify="space-between" mb={4}>
            <Badge color={snap.connected ? 'teal' : 'gold'} variant="light" size="sm" leftSection={<ShieldCheck size={12} />}>
              {snap.mode === 'hosted'
                ? 'TokenDance 托管免密在线'
                : snap.mode === 'oauth'
                  ? `已连接 · 内存托管 ${snap.keyMasked}`
                  : '未授权 · 等待连接 TokenPay'}
            </Badge>
            <Badge color={snap.mockMode ? 'yellow' : 'teal'} variant="outline" size="xs">
              {snap.mockMode ? '当前：离线演示 SIM' : '当前：真实扣费 LIVE'}
            </Badge>
          </Group>
          <Text size="xs" c="gray.3" style={{ lineHeight: 1.55 }}>
            {snap.mode === 'hosted'
              ? '当前运行于 TokenDance 宿主页，由平台全自动完成 OAuth 授权、App URL 归因与余额续跑。'
              : snap.mode === 'oauth'
                ? '已通过 PKCE OAuth / 会话内存连接 TokenDance 网关，每次开庭辩论将自动携带 X-App-URL 归因头并实时计费。'
                : '支持在本地 localhost 与独立部署页一键发起官方 S256 PKCE OAuth 登录（密钥仅驻留内存，绝不写 localStorage）。'}
          </Text>
        </div>

        {/* 一键 OAuth PKCE 登录 / 断开 */}
        {snap.mode !== 'hosted' && (
          <Group gap="xs">
            <Button
              flex={1}
              size="sm"
              color="gold"
              c="dark.9"
              fw={800}
              leftSection={<KeyRound size={15} />}
              onClick={handleOAuth}
            >
              {snap.connected ? '重新连接 TokenPay 钱包 (PKCE)' : '连接我的 TokenPay 钱包 (OAuth PKCE)'}
            </Button>
            {snap.connected && (
              <Button size="sm" variant="subtle" color="red" leftSection={<LogOut size={14} />} onClick={handleLogout}>
                解除
              </Button>
            )}
          </Group>
        )}

        {/* 离线演练 vs 实扣真机开关 */}
        <Switch
          size="xs"
          color="teal"
          checked={!snap.mockMode}
          onChange={(e) => {
            const wantLive = e.currentTarget.checked
            if (wantLive && !snap.connected) {
              setStatusMsg('请先点击上方「连接我的 TokenPay 钱包 (OAuth PKCE)」完成授权后再开启实扣模式。')
              return
            }
            setMockModeOverride(!wantLive)
          }}
          label={snap.mockMode ? '当前为免费离线演示（SIM），连接钱包后自动切为真实扣费' : '已启用 TokenPay 真实模型扣费归因（LIVE）'}
        />

        {/* 模型通道选择 */}
        <Select
          size="xs"
          label="结算模型通道（周末 DeepSeek 五折）"
          value={snap.model}
          data={MODEL_OPTIONS.map((m) => ({ value: m.value, label: m.label }))}
          onChange={(v) => v && setModelId(v)}
        />

        {/* 归因 App URL（可按需改为辩论 Agent 专属 App URL） */}
        <TextInput
          size="xs"
          label="归因 X-App-URL（如为辩论 Agent 单独建了应用，直接粘贴替换即可）"
          value={appUrlInput}
          onChange={(e) => setAppUrlInput(e.currentTarget.value)}
          onBlur={() => setAppUrl(appUrlInput)}
          rightSectionWidth={56}
          rightSection={
            <Button
              size="compact-xs"
              variant="subtle"
              color="gold"
              onClick={() => {
                setAppUrl(appUrlInput)
                notifications.show({ color: 'teal', title: 'App URL 已保存', message: appUrlInput })
              }}
            >
              保存
            </Button>
          }
        />

        {/* 查询余额 / 核销兑换码 / 官方充值 */}
        <Group gap="xs">
          <TextInput
            flex={1}
            size="xs"
            placeholder="输入 TokenDance 额度兑换码"
            value={redeemCode}
            onChange={(e) => setRedeemCode(e.currentTarget.value)}
          />
          <Button size="xs" variant="light" color="gold" loading={busy} onClick={handleRedeem}>
            核销
          </Button>
        </Group>

        <Group gap="xs" grow>
          <Button size="xs" variant="light" color="cyan" leftSection={<RefreshCw size={13} />} loading={busy} onClick={handleCheckBalance}>
            查询账户余额
          </Button>
          <Button
            size="xs"
            variant="outline"
            color="gold"
            rightSection={<ExternalLink size={13} />}
            onClick={() => openTokenDanceUrl('https://tokendance.space/billing')}
          >
            官方钱包充值
          </Button>
        </Group>

        {statusMsg && (
          <Text
            size="xs"
            c="gold.2"
            className="mono-num"
            style={{
              padding: '8px 10px',
              borderRadius: 6,
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.08)',
              whiteSpace: 'pre-wrap',
            }}
          >
            {statusMsg}
          </Text>
        )}

        <Divider label="或临时粘贴会话密钥（仅存内存，刷新即清除）" labelPosition="center" />

        <Group gap="xs">
          <PasswordInput
            flex={1}
            size="xs"
            placeholder="可选：粘贴 sk-...（不写 localStorage）"
            value={manualKey}
            onChange={(e) => setManualKey(e.currentTarget.value)}
          />
          <Button size="xs" variant="subtle" color="gray" onClick={handleSaveSessionKey}>
            载入内存
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}
