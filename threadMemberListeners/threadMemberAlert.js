const { dbExecute, dbQueryOne, fetchThreadMembers, getModRole, getLeadModRole } = require('../lib');

const ALERT_CUTOFF = 900;
const UPDATE_PERIOD = 30 * 60 * 1000;

// Ping mods to add to thread and alert if approaching member cap
module.exports = async (client, addedMembers, _removedMembers) => {
  const newMember = addedMembers.first();

  // Exit if there's no new members besides the bot, or thread member count is below cap
  if (!newMember || (newMember.id === client.user.id && addedMembers.size === 1)) {
    return;
  }

  const thread = newMember.thread;

  // Check if thread is already marked
  const alerted = await dbQueryOne('SELECT id FROM alerted_threads WHERE threadId=?', [thread.id]);
  if (alerted) {
    return;
  }

  // Fetch full member list if not done recently to get count
  const updateTs = client.threadMemberUpdate.get(thread.id);
  if (!updateTs || updateTs + UPDATE_PERIOD < Date.now()) {
    try {
      await fetchThreadMembers(thread, false);
    } catch (e) {
      console.log('Could not fetch thread members for alert');
      console.log(e);
    }
    client.threadMemberUpdate.set(thread.id, Date.now());
  }

  // Skip locked threads, and maybe it's good to not mark them so they could alert if they get unlocked?
  if (thread.members.cache.size <= ALERT_CUTOFF || thread.locked) {
    return;
  }

  // Send and record alert message
  const moderator = await getModRole(thread.guild) ?? await getLeadModRole(thread.guild);
  await thread.send(`Adding ${moderator}s to this thread as it is approaching the member cap.`);

  await dbExecute('INSERT INTO alerted_threads (threadId) VALUES (?)', [thread.id]);
};
