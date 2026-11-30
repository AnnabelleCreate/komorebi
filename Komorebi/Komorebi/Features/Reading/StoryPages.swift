import NaturalLanguage
import UIKit

/// A story broken into sentences ("units"), grouped into paragraphs and stanzas,
/// so pages can be laid out and the narrated sentence can be highlighted.
struct StoryText {
    struct Unit {
        var text: String
        var paragraph: Int
    }

    enum ParagraphKind { case prose, heading, stanza }

    struct Paragraph {
        var kind: ParagraphKind
        var units: Range<Int>
    }

    let units: [Unit]
    let paragraphs: [Paragraph]
    /// Running character count at the start of each unit, used to estimate narration timing when there are no real timings.
    private let charStarts: [Int]
    private let totalChars: Int
    /// When the narrator starts each unit, from timings.json. Nil if this story has no timings.
    private let unitStarts: [Double]?

    init(story: Story) {
        var units: [Unit] = []
        var paragraphs: [Paragraph] = []
        // Index of each unit's first word, counted the way tools/align-narration.py counts them (whitespace words in
        // reading order, headings included), so the narration timings still line up when a heading isn't shown.
        var wordStarts: [Int] = []
        var wordCount = 0
        func words(_ t: String) -> Int { t.split(whereSeparator: { $0.isWhitespace }).count }
        func add(_ texts: [String], kind: ParagraphKind) {
            let start = units.count
            for t in texts where !t.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                units.append(Unit(text: t, paragraph: paragraphs.count))
                wordStarts.append(wordCount)
                wordCount += words(t)
            }
            if units.count > start { paragraphs.append(Paragraph(kind: kind, units: start..<units.count)) }
        }
        for block in story.blocks {
            switch block.type {
            case .heading:
                // Section numbers ("I", "II") aren't shown above the text; real headings are.
                let t = block.text ?? ""
                if StoryText.isSectionNumber(t) { wordCount += words(t) } else { add([t], kind: .heading) }
            case .paragraph:
                add(StoryText.sentences(block.text ?? ""), kind: .prose)
            case .poem:
                // The poem's number (block.text) isn't shown; the stanzas follow one another.
                for stanza in block.stanzas ?? [] { add(stanza, kind: .stanza) }
            }
        }
        self.units = units
        self.paragraphs = paragraphs
        var starts: [Int] = []
        var total = 0
        for u in units { starts.append(total); total += max(1, u.text.count) }
        charStarts = starts
        totalChars = max(1, total)

        // Each unit starts at its first word; words are counted the same way tools/align-narration.py counts them.
        if let times = StoryTimings.shared.wordTimes(for: story.id) {
            unitStarts = wordStarts.map { times[min($0, times.count - 1)] }
        } else {
            unitStarts = nil
        }
    }

    /// "I", "II", "12", "IV." and the like.
    static func isSectionNumber(_ text: String) -> Bool {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        return !t.isEmpty && t.allSatisfy { "0123456789IVXLCivxlc.".contains($0) }
    }

    static func sentences(_ text: String) -> [String] {
        let tokenizer = NLTokenizer(unit: .sentence)
        tokenizer.string = text
        var out: [String] = []
        tokenizer.enumerateTokens(in: text.startIndex..<text.endIndex) { range, _ in
            out.append(text[range].trimmingCharacters(in: .whitespacesAndNewlines))
            return true
        }
        return out.isEmpty ? [text] : out
    }

    // MARK: Narration timing

    /// Whether the highlight follows real word timings (true) or an estimate from sentence length (false).
    var hasTimings: Bool { unitStarts != nil }

    /// Without timings: LibriVox recordings open with a short spoken introduction and end with a short closing,
    /// and timing inside the story is estimated from sentence length, so it can drift.
    static let introSeconds: Double = 18
    static let outroSeconds: Double = 10

    private func spokenSpan(_ duration: Double) -> (start: Double, length: Double) {
        let start = min(StoryText.introSeconds, duration * 0.1)
        let length = max(1, duration - start - min(StoryText.outroSeconds, duration * 0.05))
        return (start, length)
    }

    /// When the narrator starts a unit. Starts a moment early so the first word isn't clipped.
    func time(ofUnit index: Int, duration: Double) -> Double {
        guard !units.isEmpty else { return 0 }
        if let unitStarts { return max(0, unitStarts[max(0, min(units.count - 1, index))] - 0.15) }
        let span = spokenSpan(duration)
        let i = max(0, min(units.count - 1, index))
        return span.start + span.length * Double(charStarts[i]) / Double(totalChars)
    }

    /// The unit being narrated at a moment of the recording.
    func unit(at seconds: Double, duration: Double) -> Int {
        guard !units.isEmpty else { return 0 }
        if let unitStarts {
            // A small lead so the highlight arrives with the voice rather than just after it.
            let t = seconds + 0.25
            var lo = 0, hi = units.count - 1
            while lo < hi {
                let mid = (lo + hi + 1) / 2
                if unitStarts[mid] <= t { lo = mid } else { hi = mid - 1 }
            }
            return lo
        }
        let span = spokenSpan(duration)
        let target = Int((seconds - span.start) / span.length * Double(totalChars))
        if target <= 0 { return 0 }
        var lo = 0, hi = units.count - 1
        while lo < hi {
            let mid = (lo + hi + 1) / 2
            if charStarts[mid] <= target { lo = mid } else { hi = mid - 1 }
        }
        return lo
    }

    /// Minutes of reading left from a unit, at about 200 words a minute.
    func minutesLeft(from unit: Int) -> Int {
        let remaining = units.suffix(from: max(0, min(units.count, unit))).reduce(0) { $0 + $1.text.split(separator: " ").count }
        return max(1, Int((Double(remaining) / 200).rounded(.up)))
    }
}

/// One page: a list of paragraph slices.
struct StoryPage {
    struct Slice {
        var paragraph: Int
        var units: Range<Int>
    }
    var slices: [Slice]
    var firstUnit: Int { slices.first?.units.lowerBound ?? 0 }
    var lastUnit: Int { (slices.last?.units.upperBound ?? 1) - 1 }
    func contains(unit: Int) -> Bool { unit >= firstUnit && unit <= lastUnit }
}

/// Lays a story out into pages that fit the reader at the chosen size and typeface.
enum StoryPaginator {
    static func paragraphSpacing(_ size: Double) -> CGFloat { CGFloat(size * 0.9) }
    static func lineSpacing(_ size: Double) -> CGFloat { CGFloat(size * 0.45) }

    static func text(for slice: StoryPage.Slice, in story: StoryText) -> String {
        let kind = story.paragraphs[slice.paragraph].kind
        return story.units[slice.units].map(\.text).joined(separator: kind == .stanza ? "\n" : " ")
    }

    /// Which sentence of a slice is under a tap, by laying the slice's text out the same way the page shows it.
    static func unit(at point: CGPoint, in slice: StoryPage.Slice, of story: StoryText, size: Double, serif: Bool, width: CGFloat) -> Int {
        let separator = story.paragraphs[slice.paragraph].kind == .stanza ? "\n" : " "
        var string = ""
        var ranges: [(unit: Int, end: Int)] = []
        for (n, i) in slice.units.enumerated() {
            if n > 0 { string += separator }
            string += story.units[i].text
            ranges.append((i, (string as NSString).length))
        }
        let style = NSMutableParagraphStyle()
        style.lineSpacing = lineSpacing(size)
        let storage = NSTextStorage(string: string, attributes: [.font: KFont.readingUIFont(CGFloat(size), serif: serif), .paragraphStyle: style])
        let layout = NSLayoutManager()
        let container = NSTextContainer(size: CGSize(width: max(1, width), height: .greatestFiniteMagnitude))
        container.lineFragmentPadding = 0
        layout.addTextContainer(container)
        storage.addLayoutManager(layout)
        let index = layout.characterIndex(for: point, in: container, fractionOfDistanceBetweenInsertionPoints: nil)
        return ranges.first { index < $0.end }?.unit ?? slice.units.upperBound - 1
    }

    static func pages(for story: StoryText, size: Double, serif: Bool, pageSize: CGSize) -> [StoryPage] {
        guard pageSize.width > 40, pageSize.height > 80, !story.units.isEmpty else {
            return [StoryPage(slices: story.paragraphs.indices.map { StoryPage.Slice(paragraph: $0, units: story.paragraphs[$0].units) })]
        }
        let bodyFont = KFont.readingUIFont(CGFloat(size), serif: serif)
        let headingFont = UIFont(name: "Urbanist-Bold", size: UIFontMetrics(forTextStyle: .body).scaledValue(for: CGFloat(size) + 2))
            ?? UIFont.boldSystemFont(ofSize: CGFloat(size) + 2)
        let style = NSMutableParagraphStyle()
        style.lineSpacing = lineSpacing(size)
        // A little room for differences between UIKit and SwiftUI text layout.
        let available = pageSize.height * 0.94
        let gap = paragraphSpacing(size)

        func height(_ slice: StoryPage.Slice) -> CGFloat {
            let p = story.paragraphs[slice.paragraph]
            let string = text(for: slice, in: story)
            let font = p.kind == .heading ? headingFont : bodyFont
            let rect = (string as NSString).boundingRect(
                with: CGSize(width: pageSize.width, height: .greatestFiniteMagnitude),
                options: [.usesLineFragmentOrigin, .usesFontLeading],
                attributes: [.font: font, .paragraphStyle: style], context: nil)
            return ceil(rect.height) + (p.kind == .heading ? 12 : 0)
        }

        var pages: [StoryPage] = []
        var current: [StoryPage.Slice] = []
        var used: CGFloat = 0

        for (pi, paragraph) in story.paragraphs.enumerated() {
            var start = paragraph.units.lowerBound
            while start < paragraph.units.upperBound {
                let spacing = current.isEmpty ? 0 : gap
                let whole = StoryPage.Slice(paragraph: pi, units: start..<paragraph.units.upperBound)
                let h = height(whole)
                // Keep a heading with what follows it.
                let isHeading = paragraph.kind == .heading
                if used + spacing + h <= available && !(isHeading && used + spacing + h > available * 0.85) {
                    current.append(whole)
                    used += spacing + h
                    break
                }
                // Fit as many sentences as possible on this page.
                var fit = 0
                if !isHeading {
                    var count = 1
                    while start + count <= paragraph.units.upperBound {
                        let slice = StoryPage.Slice(paragraph: pi, units: start..<(start + count))
                        if used + spacing + height(slice) <= available { fit = count; count += 1 } else { break }
                    }
                }
                if fit > 0 {
                    current.append(StoryPage.Slice(paragraph: pi, units: start..<(start + fit)))
                    start += fit
                }
                if current.isEmpty {
                    // A single sentence taller than the page: give it a page of its own.
                    current.append(StoryPage.Slice(paragraph: pi, units: start..<(start + 1)))
                    start += 1
                }
                pages.append(StoryPage(slices: current))
                current = []
                used = 0
            }
        }
        if !current.isEmpty { pages.append(StoryPage(slices: current)) }
        return pages
    }
}
