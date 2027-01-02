import { Temporal } from '@js-temporal/polyfill';
import { Set, List, Record, type RecordOf } from 'immutable';
import { makeTimeNotification, makeWorldUpdates, type StateContainerSerialization, type TimeNotification, type UpdateFnResult, type WorldUpdates } from '../state/world';
import { isError } from 'es-toolkit';
import { Commands } from '../state/commands';

export namespace Timekeeping {
    export namespace Meeting {
        const stateKey = "meetingChains"
        export type TimerChain = {
            uuid: string;
            stateKey: string;
            notifications: List<RecordOf<TimeNotification>>;
            itemTimers: List<RecordOf<TimeNotification>>;
            currentItemTimer: RecordOf<TimeNotification> | undefined;
            intendedDuration: Temporal.Duration;
            runningBudget: Temporal.Duration;
        }
        const meetingTimerChainDefaults: TimerChain = {
            uuid: "nouuidset",
            stateKey: stateKey,
            notifications: List(),
            itemTimers: List(),
            currentItemTimer: undefined,
            intendedDuration: Temporal.Duration.from({ minutes: 60 }),
            runningBudget: Temporal.Duration.from({ minutes: 60 })
        }
        type MeetingChainUpdateResult = UpdateFnResult<TimerChain>

        export const factory: Record.Factory<TimerChain> = Record(meetingTimerChainDefaults)
        export const serializer: StateContainerSerialization<TimerChain> = {
            stateKey: stateKey,
            toRecord: function (obj: any): RecordOf<TimerChain> {
                return factory({
                    ...obj,
                    notifications: List((obj.notifications ?? []).map(makeTimeNotification)),
                    itemTimers: List((obj.itemTimers ?? []).map(makeTimeNotification)),
                    intendedDuration: Temporal.Duration.from(obj.intendedDuration),
                    runningBudget: Temporal.Duration.from(obj.runningBudget),
                    currentItemTimer: obj.currentItemTimer ? makeTimeNotification(obj.currentItemTimer) : undefined,
                })
            }
        }

        export function create(
            uuid: string = crypto.randomUUID(),
            intendedDuration: Temporal.Duration,
            timers: List<RecordOf<TimeNotification>>,
            notifications?: List<RecordOf<TimeNotification>>,
        ): RecordOf<TimerChain> {
            const itemTotalDuration = timers.reduce((acc: Temporal.Duration, item: RecordOf<TimeNotification>) => {
                return acc.add(item.duration)
            }, new Temporal.Duration())
            const runningBudget = intendedDuration.subtract(itemTotalDuration)
            return factory({
                uuid: uuid,
                notifications: notifications ?? List(),
                itemTimers: timers,
                intendedDuration: intendedDuration,
                runningBudget: runningBudget,
            })
        }
        Commands.registerCreateCommand(
            create,
            "timerchain_create",
            json => [
                crypto.randomUUID(), 
                json.intendedDuration, 
                List((json.timers ?? []).map(makeTimeNotification)),
                List((json.notifications ?? []).map(makeTimeNotification)),
            ],
            stateKey
        )

        export function deleteChain(
            timerChain: RecordOf<TimerChain>
        ): RecordOf<WorldUpdates> {
            return makeWorldUpdates({
                endTimers: Set(timerChain.itemTimers.map(t => t.uuid).concat(timerChain.notifications.map(t => t.uuid)))
            })
        }
        Commands.registerDeleteCommand(
            deleteChain,
            "timerchain_delete",
            json => [],
            stateKey
        )

        export function advance(chain: RecordOf<TimerChain>): MeetingChainUpdateResult {
            var result = chain
            var updates = makeWorldUpdates()
            const currentTimer = result.currentItemTimer
            var index = -1
            if (currentTimer !== undefined) {
                updates = updates.update('endTimers', t => t.add(currentTimer.uuid))
                index = chain.itemTimers.findIndex(t => t.uuid === currentTimer?.uuid)
            }
            if (chain.currentItemTimer) {
                result = result.set('runningBudget', chain.runningBudget.subtract(getItemElapsedTime(chain.currentItemTimer)))
            }
            var nextTimer = chain.itemTimers.get(index + 1, undefined)
            if (!nextTimer) {
                return [result, updates]
            }
            nextTimer = nextTimer.set('start', Temporal.Now.instant())
            updates = updates.update('startTimers', t => t.push(nextTimer!))
            result = result.merge({
                currentItemTimer: nextTimer,
            })
            return [result, updates]
        }
        Commands.registerUpdateCommand(
            advance,
            "timerchain_advance",
            json => [],
            stateKey,
        )

        export function start(chain: RecordOf<TimerChain>): MeetingChainUpdateResult {
            const result = advance(chain)
            if (isError(result)) {
                return result
            }
            const [mtc, updates] = result
            const mtc2 = mtc.update('notifications', l => l.map((t) => t.set('start', Temporal.Now.instant())))
            const worldUpdates2 = updates.update('startTimers', t => t.concat(mtc2.notifications))
            return [mtc2, worldUpdates2]
        }
        Commands.registerUpdateCommand(
            start,
            "timerchain_start",
            json => [],
            stateKey,
        )
    }

    function getItemElapsedTime(timer: RecordOf<TimeNotification>): Temporal.Duration {
        if (!timer.start) {
            return Temporal.Duration.from({ minutes: 0 })
        }
        return Temporal.Now.instant().since(timer.start)
    }
}