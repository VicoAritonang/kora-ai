package verifier

import (
	"testing"

	"github.com/koraai/koraai/internal/domain"
	"github.com/koraai/koraai/internal/locale"
)

func TestNumbersNotInPackages_Dollars(t *testing.T) {
	locale.SetDisplay(locale.Display{Currency: "USD", IDRPerUnit: 16400})
	defer locale.SetDisplay(locale.Display{Currency: "IDR"})

	budget := int64(3000 * 16400)
	p := domain.Package{TotalIDR: 2_500 * 16400, LiveIDR: 2_000 * 16400, EstimateIDR: 500 * 16400, BufferIDR: 250 * 16400, BudgetIDR: &budget}
	if got := Rupiah(p.TotalIDR); got != "$2,500" {
		t.Fatalf("display %q", got)
	}
	text := "The Balanced package totals $2,500 ($2,000 live, about $500 estimated), within your $3,000 budget with $250 kept as a buffer."
	if bad := NumbersNotInPackages(text, []domain.Package{p}); len(bad) != 0 {
		t.Fatalf("known amounts flagged: %v", bad)
	}
	if bad := NumbersNotInPackages("A cheaper option costs $1,234.", []domain.Package{p}); len(bad) != 1 {
		t.Fatalf("invented amount not flagged: %v", bad)
	}
}
