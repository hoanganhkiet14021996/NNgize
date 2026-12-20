import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const qstashToken = Deno.env.get('QSTASH_TOKEN')
  const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY')
  const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY')
  const vapidSubject = Deno.env.get('VAPID_SUBJECT') || 'mailto:nngize@example.com'

  const db = createClient(supabaseUrl, serviceKey)
  const body = await req.json().catch(() => ({})) as Record<string, unknown>
  const action = body.action as string | undefined

  if (action === 'subscribe') {
    const subscription = body.subscription as { endpoint?: string } | undefined
    if (!subscription?.endpoint) return json({ error: 'Missing subscription endpoint' }, 400)
    const { error } = await db.from('trn_push_subscriptions').upsert({
      endpoint: subscription.endpoint,
      subscription,
      updated_at: new Date().toISOString(),
    })
    if (error) return json({ error: error.message }, 500)
    return json({ ok: true })
  }

  if (action === 'unsubscribe') {
    const endpoint = body.endpoint as string | undefined
    if (!endpoint) return json({ error: 'Missing endpoint' }, 400)
    await db.from('trn_push_subscriptions').delete().eq('endpoint', endpoint)
    return json({ ok: true })
  }

  if (action === 'cancel') {
    const jobId = body.jobId as string | undefined
    if (jobId && qstashToken) {
      await fetch(`https://qstash.upstash.io/v2/messages/${encodeURIComponent(jobId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${qstashToken}` },
      }).catch(() => undefined)
    }
    return json({ ok: true })
  }

  if (action === 'schedule') {
    const endpoint = body.endpoint as string | undefined
    const delaySec = Math.max(1, Math.min(3600, Number(body.delaySec ?? 60)))
    const prevJobId = body.prevJobId as string | undefined
    if (!endpoint) return json({ error: 'Missing endpoint' }, 400)
    if (!qstashToken) return json({ error: 'Missing QSTASH_TOKEN' }, 500)

    if (prevJobId) {
      await fetch(`https://qstash.upstash.io/v2/messages/${encodeURIComponent(prevJobId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${qstashToken}` },
      }).catch(() => undefined)
    }

    const selfUrl = `${supabaseUrl}/functions/v1/rest-push`
    const res = await fetch(`https://qstash.upstash.io/v2/publish/${selfUrl}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${qstashToken}`,
        'Content-Type': 'application/json',
        'Upstash-Delay': `${delaySec}s`,
      },
      body: JSON.stringify({
        action: 'deliver',
        endpoint,
        title: body.title || 'Hết giờ nghỉ!',
        body: body.body || 'Đến giờ vào set tiếp theo',
      }),
    })

    if (!res.ok) {
      return json({ error: `QStash error ${res.status}: ${await res.text()}` }, 502)
    }
    const data = await res.json() as { messageId?: string }
    return json({ ok: true, jobId: data.messageId })
  }

  if (action === 'deliver') {
    const endpoint = body.endpoint as string | undefined
    if (!endpoint) return json({ error: 'Missing endpoint' }, 400)
    if (!vapidPublic || !vapidPrivate) {
      return json({ error: 'Missing VAPID keys' }, 500)
    }

    const { data: row } = await db
      .from('trn_push_subscriptions')
      .select('subscription')
      .eq('endpoint', endpoint)
      .maybeSingle()

    if (!row?.subscription) return json({ ok: false, reason: 'Subscription not found' }, 404)

    webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate)
    try {
      await webpush.sendNotification(
        row.subscription as webpush.PushSubscription,
        JSON.stringify({
          title: body.title || 'Hết giờ nghỉ!',
          body: body.body || 'Đến giờ vào set tiếp theo',
          tag: 'nngize-rest',
          url: './',
        }),
      )
      return json({ ok: true })
    } catch (err: unknown) {
      const statusCode = (err as { statusCode?: number }).statusCode
      if (statusCode === 404 || statusCode === 410) {
        await db.from('trn_push_subscriptions').delete().eq('endpoint', endpoint)
      }
      return json({ error: String(err) }, 502)
    }
  }

  return json({ error: 'Unknown action' }, 400)
})
