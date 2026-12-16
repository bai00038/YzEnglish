export function paymentEmailMessage(status?: string, en = false) {
  if (en) {
    if (status === 'sent') return 'Your membership code has been emailed to you. Please check your inbox (and spam folder).';
    if (['disabled', 'not_configured', 'unconfigured', 'pending_configuration'].includes(status || '')) return 'Email delivery is not enabled yet. Please save your membership code. Contact us if you need help.';
    if (['failed', 'error', 'send_failed'].includes(status || '')) return 'We could not email your membership code. Please save it here, retry, or contact us.';
    return 'Email delivery is not confirmed yet. Please save your membership code, retry, or contact us.';
  }
  if (status === 'sent') return '会员码已发送到你的邮箱，请注意查收（没看到先翻一下垃圾箱）。';
  if (['disabled', 'not_configured', 'unconfigured', 'pending_configuration'].includes(status || '')) return '邮件发送尚未启用，请先保存会员码。如需帮助，请联系我们。';
  if (['failed', 'error', 'send_failed'].includes(status || '')) return '会员码邮件发送失败，请先保存会员码，可重试发送或联系我们。';
  return '会员码邮件尚未确认发送，请先保存会员码，可重试查询或联系我们。';
}
