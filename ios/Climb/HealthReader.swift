#if CLIMB_HEALTHKIT
import HealthKit
import WebKit

// No background delivery and no writes. One user-initiated snapshot at a time.
@MainActor
final class HealthReader: NSObject, WKScriptMessageHandlerWithReply {
    static func register(in controller: WKUserContentController) {
        guard HKHealthStore.isHealthDataAvailable() else { return }
        controller.addScriptMessageHandler(HealthReader(), contentWorld: .page, name: "climbHealth")
    }

    private let store = HKHealthStore()
    private let mass = HKQuantityType(.bodyMass)
    private let steps = HKQuantityType(.stepCount)
    private let energy = HKQuantityType(.activeEnergyBurned)
    private var busy = false

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
        guard !busy, message.frameInfo.isMainFrame, AppAssets.isLocal(message.frameInfo.request.url),
              let request = message.body as? [String: String], request["mode"] == "snapshot" else {
            replyHandler(nil, "Unable to read Health right now.")
            return
        }
        busy = true
        Task { @MainActor in
            defer { busy = false }
            do {
                let types: Set<HKObjectType> = [mass, steps, energy, HKObjectType.workoutType()]
                try await store.requestAuthorization(toShare: [], read: types)
                let result = try await snapshot()
                replyHandler(result, nil)
            } catch {
                replyHandler(nil, "Could not read Health. Unlock this iPhone, check sharing in Health or use an export.")
            }
        }
    }

    private func sum(_ type: HKQuantityType, unit: HKUnit, during range: NSPredicate) async throws -> Double? {
        let predicate = HKSamplePredicate.quantitySample(type: type, predicate: range)
        let query = HKStatisticsQueryDescriptor(predicate: predicate, options: .cumulativeSum)
        do {
            return try await query.result(for: store)?.sumQuantity()?.doubleValue(for: unit)
        } catch let error as HKError where error.code == .errorNoData {
            return nil
        }
    }

    private func snapshot() async throws -> [String: Any] {
        let now = Date()
        let iso = ISO8601DateFormatter()
        let local = DateFormatter()
        local.locale = Locale(identifier: "en_US_POSIX")
        local.calendar = Calendar(identifier: .gregorian)
        local.timeZone = .current
        local.dateFormat = "yyyy-MM-dd"
        let weightQuery = HKSampleQueryDescriptor(
            predicates: [.quantitySample(type: mass)],
            sortDescriptors: [SortDescriptor(\.endDate, order: .reverse)], limit: 1)
        let workoutQuery = HKSampleQueryDescriptor(
            predicates: [.workout()],
            sortDescriptors: [SortDescriptor(\.startDate, order: .reverse)], limit: 5)
        let weights = try await weightQuery.result(for: store)
        let sessions = try await workoutQuery.result(for: store)
        let range = HKQuery.predicateForSamples(withStart: Calendar.current.startOfDay(for: now), end: now)
        let count = try await sum(steps, unit: .count(), during: range)
        let calories = try await sum(energy, unit: .kilocalorie(), during: range)
        var days: [[String: Any]] = []
        if count != nil || calories != nil {
            days.append(["day": local.string(from: now), "steps": json(count), "activeKcal": json(calories)])
        }
        var latest: [String: Any]?
        if let weight = weights.first {
            latest = ["at": iso.string(from: weight.startDate), "day": local.string(from: weight.startDate),
                      "kg": weight.quantity.doubleValue(for: .gramUnit(with: .kilo))]
        }
        let workouts: [[String: Any]] = sessions.map { sample in
            let kcal = sample.statistics(for: energy)?.sumQuantity()?.doubleValue(for: .kilocalorie())
            return ["start": iso.string(from: sample.startDate), "end": iso.string(from: sample.endDate),
                    "day": local.string(from: sample.startDate), "minutes": sample.duration / 60,
                    "energyKcal": json(kcal), "activity": activityName(sample.workoutActivityType)]
        }
        return ["importedAt": iso.string(from: now), "latestWeight": json(latest),
                "days": days, "workouts": workouts]
    }

    private func json(_ value: Any?) -> Any { value ?? NSNull() }

    private func activityName(_ type: HKWorkoutActivityType) -> String {
        switch type {
        case .running: return "Running"
        case .walking: return "Walking"
        case .cycling: return "Cycling"
        case .swimming: return "Swimming"
        case .climbing: return "Climbing"
        case .hiking: return "Hiking"
        case .rowing: return "Rowing"
        case .traditionalStrengthTraining, .functionalStrengthTraining: return "Strength training"
        case .highIntensityIntervalTraining: return "Interval training"
        case .yoga: return "Yoga"
        default: return "Workout"
        }
    }
}
#endif
