import { sequelize } from '../../config/database';
import { Message } from '../../models';
import { messageRepository } from '../../repositories/message.repository';
import { encrypt } from '../../utils/crypto.util';

const ID = 'f3b0c442-98fc-4c14-9afb-f4c8996fb924';

describe('stored messages', () => {
  afterEach(() => jest.restoreAllMocks());

  it('are readable in a conversation and in the inbox', async () => {
    const query = jest.spyOn(sequelize, 'query') as jest.SpyInstance;
    query.mockResolvedValueOnce([{ total: '1' }]).mockResolvedValueOnce([{ content: encrypt('Hello') }]);
    expect((await messageRepository.findConversation('a', 'b')).messages[0].content).toBe('Hello');

    query.mockResolvedValueOnce([{ partnerId: 'b', lastMessage: encrypt('Bye') }]);
    expect((await messageRepository.findConversationList('a'))[0].lastMessage).toBe('Bye');
  });

  it('accept the longest text that the API allows', async () => {
    const message = Message.build({ senderId: ID, receiverId: ID, content: 'x'.repeat(4000) });
    await expect(message.validate()).resolves.toBeDefined();
  });
});
