import {
  AllocatePartnersUseCase,
  AutoActivatePendingCampaignsUseCase,
} from '../modules/campaigns/application/Campaign.usecases.js';
import { MongoCampaignRepository } from '../modules/campaigns/infrastructure/Campaign.mongo.repository.js';
import { recordAudit } from '../modules/audit/index.js';
import { env } from '../shared/config/env.js';
import { JobRunModel, withJobHealth } from './job-health.js';

/**
 * Growth campaign sweep.
 *
 * The retired `allocation-due` job allocated shared-pool leads to the old
 * `CampaignModel`. This job now does two things every 15 minutes:
 * 1. auto-activates Pending campaigns that exceeded the review window and
 *    still pass the normal owner/flight eligibility gates;
 * 2. places activated partners into active Growth Campaigns, so campaign
 *    owners do not need an admin to press "Run allocation".
 */

let running = false;

export const buildGrowthAllocationDueJob = (deps = {}) => {
  const repo = deps.repo ?? new MongoCampaignRepository();
  return {
    allocate: deps.allocate ?? new AllocatePartnersUseCase({ repo }),
    autoActivate: deps.autoActivate ?? new AutoActivatePendingCampaignsUseCase({
      repo,
      audit: deps.audit ?? recordAudit,
    }),
    runs: deps.runs ?? JobRunModel,
    limit: deps.limit ?? 50,
    pendingAutoActivate: deps.pendingAutoActivate ?? env.campaigns.pendingAutoActivate,
    pendingAutoActivateHours: deps.pendingAutoActivateHours ?? env.campaigns.pendingAutoActivateHours,
  };
};

export async function runGrowthAllocationDueJob(deps = {}) {
  if (running) return { allocated: [], skipped: true, reason: 'already-running' };
  running = true;
  const started = Date.now();
  try {
    const {
      allocate,
      autoActivate,
      runs,
      limit,
      pendingAutoActivate,
      pendingAutoActivateHours,
    } = buildGrowthAllocationDueJob(deps);

    const result = await withJobHealth(runs, 'growth-campaign-allocation', async () => {
      let activation = { scanned: 0, activated: [], skipped: [] };
      let autoActivationError = null;

      if (pendingAutoActivate) {
        try {
          activation = await autoActivate.execute({
            hours: pendingAutoActivateHours,
            limit,
          });
        } catch (error) {
          // Activation failure must not stop allocation for campaigns that are
          // already active. The health summary records the partial failure.
          autoActivationError = error?.message ?? String(error);
        }
      }

      const allocation = await allocate.execute({ campaignId: null, limit });
      return {
        ...allocation,
        autoActivation: {
          scanned: activation.scanned,
          activated: activation.activated.map((campaign) => ({
            id: campaign.id,
            name: campaign.name,
          })),
          skipped: activation.skipped,
          ...(autoActivationError ? { error: autoActivationError } : {}),
        },
      };
    });

    const count = result?.allocated?.length ?? 0;
    const autoActivated = result?.autoActivation?.activated?.length ?? 0;
    if (autoActivated > 0) {
      console.log(`[jobs] growth-activation: ${autoActivated} pending campaign${autoActivated === 1 ? '' : 's'} auto-activated after ${pendingAutoActivateHours}h`);
    }
    if (count > 0) {
      console.log(`[jobs] growth-allocation: ${count} partner${count === 1 ? '' : 's'} placed in ${Date.now() - started}ms`);
    }
    return result;
  } catch (error) {
    console.error('[jobs] growth-allocation crashed:', error?.message ?? error);
    return { allocated: [], skipped: false, error: error?.message ?? String(error) };
  } finally {
    running = false;
  }
}
