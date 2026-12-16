import { useEffect } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { KitPageLayout } from '@/app/components/KitEntryCard';
import { PageSectionHeader } from '@/app/components/PageSectionHeader';
import { LearningEmptyState } from '@/app/components/LearningEmptyState';
import { MessageListCard, MessageDetailCard } from '@/app/components/MessageCard';
import { markMessagesRead, useMessages } from '@/data/messages';
import '@/styles/learning.css';
import '@/styles/messages.css';

function useEn() { return useLocation().pathname.startsWith('/en'); }

export function MessagesPage() {
  const en = useEn();
  const { messages, unread, loading } = useMessages();
  return <KitPageLayout className="section-page">
    <PageSectionHeader title={en ? 'Messages' : '消息中心'} description={en ? 'Learning reminders and site announcements' : '查看学习提醒与全站公告'} back={{ to: en ? '/en/my-learning' : '/my-learning', label: en ? 'Back to My Learning' : '返回我的学习' }} />
    {unread.length > 0 && <button type="button" className="learning-text-button message-mark-all" onClick={() => markMessagesRead(unread)}>{en ? 'Mark all as read' : '全部标为已读'}</button>}
    {messages.length > 0 ? <div className="message-list">{messages.map(message => <MessageListCard key={message.id} message={message} unread={unread.includes(message.id)} />)}</div>
      : loading ? <p className="learning-empty" role="status">{en ? 'Loading messages…' : '正在加载消息…'}</p> : en ? <LearningEmptyState kind="messages" title="No new messages" description="Learning reminders and site announcements will appear here." action={<Link className="learning-empty-action" to="/en/my-learning">Back to My Learning<span aria-hidden="true"> ›</span></Link>} /> : <LearningEmptyState kind="messages" />}
  </KitPageLayout>;
}

export function MessageDetailPage() {
  const en = useEn();
  const [params] = useSearchParams();
  const id = params.get('id');
  const { messages, unread, loading } = useMessages();
  const message = messages.find(item => item.id === id);
  const isUnread = Boolean(message && unread.includes(message.id));
  useEffect(() => {
    if (message && isUnread) markMessagesRead([message.id]);
  }, [message?.id, isUnread]);
  return <KitPageLayout className="section-page">
    <Link className="page-section-back message-back" to={en ? '/en/my-learning/messages' : '/my-learning/messages'}><ArrowLeft size={16} aria-hidden="true" />{en ? 'Back to Messages' : '返回消息中心'}</Link>
    {message ? <MessageDetailCard message={message} /> : loading ? <p className="learning-empty" role="status">{en ? 'Loading messages…' : '正在加载消息…'}</p>
      : <div className="learning-card message-missing"><h1>{en ? 'Message not found' : '消息不存在或已下线'}</h1><p>{en ? 'Go back to Messages to see other messages.' : '返回消息中心查看其他消息。'}</p></div>}
  </KitPageLayout>;
}
