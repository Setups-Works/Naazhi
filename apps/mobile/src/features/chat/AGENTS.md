# features/chat (app)

## Chat kit (`kit/`)

The conversation and composer are built from fifteen small pieces, named like the web's (`apps/web/src/components/app/chat/kit`): `ChatLayout`, `ChatMessageList`, `ChatLayoutScrollButton`, `ChatMessage`, `ChatMessageBubble`, `ChatMessageMetadata`, `ChatSystemMessage`, `ChatToolCalls` (shown cards and Create-drafts), `ChatTokenizedText` (links in a person's message), `ChatComposer`, `ChatComposerDrawer` (attachment previews: pictures, audio), `ChatComposerInput`, `ChatComposerTokenElement`, `ChatDictationButton` (voice recording) and `ChatSendButton`. Change one piece, not the screens; keep the names the same on both platforms.

## Drafts with many to-dos

`streamReply` sends `lists: true`, which lets the assistant answer with one `tasks` draft holding many to-dos (birthdays, bills). `ChatToolCalls` shows it with a checkbox per to-do and sends the kept ones as `items` to `/api/v1/ai/actions`; "Open to-dos" goes to `/todo?v=inbox`. "Create all" leaves out drafts that change, delete or send something (`needsOwnButton`, shared with the web). The web's twin is `components/app/chat/ChatActionProposal.tsx`: change both.

## Sources, modes, sub chats, YouDo

`kit/Sources.tsx` shows round site icons (tap for the card, tap the card for the page), loaded through our server with `hooks/useSessionCookie`. `replyOptions` holds the mode and the web switch. A sub chat starts from an answer's branch button. YouDo drafts and lists are in `ChatToolCalls` and `shown/YouDoShown.tsx`; the page is `features/settings/pages/YouDoPage.tsx`. The web's twins are in `components/app/chat`: change both.

## Apps and widgets in chat

The plug button opens `ConnectorsSheet`: every Google and Zoho tool as a chip, whether connected or not. A connected one is ticked for the message; another starts the provider's own sign-in. While an answer is being worked out the list shows a moving "Thinking" line with the current step. A widget draft is `features/widgets/WidgetDraft` with "Customise". The web's twins are `components/app/chat/ConnectorsMenu.tsx` and the kit: change both.
